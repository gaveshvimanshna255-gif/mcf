// ============================================================================
// Movie Mania LK — Admin session layer
//
// Issues a signed session token, stores a revocable server-side session row,
// and resolves every request into an authorization context.
//
// Two auth methods are supported during the migration:
//   - 'bearer': Authorization header (existing admin UI). No CSRF needed.
//   - 'cookie': __Host-mm_admin HttpOnly cookie (new UI/middleware). CSRF +
//               Origin checks are required for mutations.
// ============================================================================

import { createAdminToken, verifyAdminTokenClaims } from './adminAuth.js';
import { resolvePermissions } from './rbac.js';
import {
  getSession,
  putSession,
  patchSession,
  deleteSession,
  getAdminUser,
  getAdminUsers,
} from './rtdb.js';
import { randomHex } from './passwords.js';

export const SESSION_COOKIE = '__Host-mm_admin';
export const LEGACY_UID = 'legacy-admin';
const IDLE_MS = 8 * 60 * 60 * 1000; // 8 hours idle
const MAX_AGE_SECONDS = 60 * 60 * 12; // matches adminAuth.js token TTL

function parseCookies(request) {
  const out = {};
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

async function sha256hex(value) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(String(value))
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function getTokenFromRequest(request) {
  const auth = request.headers.get('authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const headerToken = request.headers.get('x-admin-token');
  if (headerToken) return headerToken.trim();
  return parseCookies(request)[SESSION_COOKIE] || '';
}

// An explicit Authorization / X-Admin-Token header can only be attached by
// same-origin JavaScript, so it is not reachable by a cross-site form post.
// The cookie alone is the CSRF-sensitive path.
function hasExplicitAuthHeader(request) {
  const auth = request.headers.get('authorization') || '';
  return /^Bearer\s+\S+/i.test(auth) || !!request.headers.get('x-admin-token');
}

function isBreakGlassEnabled() {
  return String(process.env.ALLOW_LEGACY_ADMIN_LOGIN || '').toLowerCase() === 'true';
}

async function ownersExist() {
  const users = (await getAdminUsers()) || {};
  return Object.values(users).some(
    (u) => u && u.role === 'owner' && u.status === 'active'
  );
}

/**
 * Creates and persists a new admin session.
 * @returns {{sid:string, token:string, csrfToken:string, expiresAt:number}}
 */
export async function createSession({ request, uid, email, role, idToken, refreshToken, sv = 1 }) {
  const sid = randomHex(32);
  const csrfToken = randomHex(32);
  const csrfHash = await sha256hex(csrfToken);
  const now = Date.now();

  try {
    await putSession(sid, {
      uid,
      role,
      csrfHash,
      ip:
        (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
        request.headers.get('x-real-ip') ||
        'unknown',
      userAgent: String(request.headers.get('user-agent') || '').slice(0, 300),
      createdAt: now,
      lastSeenAt: now,
      expiresAt: now + MAX_AGE_SECONDS * 1000,
      revokedAt: null,
      sv,
      // Server-only Firebase tokens used for self-service password changes.
      idToken: idToken || null,
      refreshToken: refreshToken || null,
    });
  } catch (err) {
    console.warn('[AdminSession] putSession non-fatal error:', err?.message || err);
  }

  const token = await createAdminToken({
    role,
    sub: uid,
    uid,
    sid,
    sv,
    email: email || '',
  });

  return { sid, token, csrfToken, expiresAt: now + MAX_AGE_SECONDS * 1000 };
}

/**
 * Resolves a request into an authorization context, or null if unauthenticated.
 */
export async function resolveContext(request, explicitToken = '') {
  const token = explicitToken || getTokenFromRequest(request);
  const claims = await verifyAdminTokenClaims(token);
  if (!claims) return null;

  const authMethod = hasExplicitAuthHeader(request) ? 'bearer' : 'cookie';
  const now = Date.now();

  // Pre-RBAC tokens (Phase 0) have no sid.
  if (!claims.sid) {
    return {
      uid: claims.uid || claims.sub || 'owner',
      email: claims.email || 'admin@moviemanialk.com',
      name: 'Owner',
      role: claims.role || 'owner',
      permissions: resolvePermissions(claims.role || 'owner', null),
      sid: null,
      sv: claims.sv || 1,
      csrfHash: null,
      authMethod,
      mustChangePassword: false,
      trusted: true,
      legacy: true,
    };
  }

  let session = null;
  try {
    session = await getSession(claims.sid);
  } catch (_) {}

  if (session) {
    if (session.revokedAt || session.expiresAt <= now) return null;
    if (session.uid !== claims.uid || session.role !== claims.role) return null;
  }

  const uid = claims.uid || claims.sub || 'owner';
  let user = null;
  if (uid !== 'owner' && uid !== LEGACY_UID) {
    try {
      user = await getAdminUser(uid);
      if (!user) return null;
      if (user.status !== 'active') return null;
      if (user.role !== claims.role) return null;
    } catch (_) {
      // Fail closed: without the live user record we cannot trust per-user
      // permission overrides, so the session is treated as unauthenticated.
      return null;
    }
  }

  if (session && now - Number(session.lastSeenAt || 0) > IDLE_MS) {
    await revokeSession(session.sid || claims.sid);
    return null;
  }

  // Throttled activity update — avoids a write on every single request.
  if (session && now - Number(session.lastSeenAt || 0) > 60_000) {
    patchSession(claims.sid, { lastSeenAt: now }).catch(() => {});
  }

  return {
    uid,
    email: user?.email || claims.email || '',
    name: user?.name || '',
    role: claims.role,
    permissions: resolvePermissions(claims.role, user?.permissions),
    sid: claims.sid,
    sv: Number(claims.sv || 1),
    csrfHash: session ? session.csrfHash : null,
    authMethod,
    mustChangePassword: !!user?.mustChangePassword,
    mfaEnabled: !!user?.mfa?.enabled,
    trusted: !!user?.trusted,
    legacy: uid === LEGACY_UID,
    session,
  };
}

async function legacyPermitted() {
  if (isBreakGlassEnabled()) return true;
  return !(await ownersExist());
}

export async function revokeSession(sid) {
  if (!sid) return;
  await patchSession(sid, { revokedAt: Date.now() }).catch(() => {});
}

export async function revokeAllSessions(uid) {
  // Session ids are not indexed by uid, so callers should bump sessionVersion
  // on the user record instead. This helper is kept for explicit single revoke.
  return false;
}

export function sessionCookieHeader(token) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE_SECONDS}`;
}

export function clearSessionCookieHeader() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

export async function csrfMatches(request, ctx) {
  if (!ctx || !ctx.csrfHash) return false;
  const supplied = request.headers.get('x-csrf-token') || '';
  if (!supplied) return false;
  return constantTimeEqual(await sha256hex(supplied), ctx.csrfHash);
}

export function isTrustedOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const originUrl = new URL(origin);
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
    const allowed = new Set([host, host.replace(/^www\./, ''), `www.${host.replace(/^www\./, '')}`]);
    return allowed.has(originUrl.host);
  } catch (_) {
    return false;
  }
}

export function isMutation(method) {
  return !['GET', 'HEAD', 'OPTIONS'].includes(String(method || '').toUpperCase());
}

/**
 * Combined guard for new endpoints. Returns { allowed, ctx, response }.
 */
export async function guard(request, permission, respondError) {
  try {
    const ctx = await resolveContext(request);
    if (!ctx) {
      return { allowed: false, ctx: null, response: respondError('Unauthorized', 401) };
    }
    if (ctx.mustChangePassword) {
      return {
        allowed: false,
        ctx,
        response: respondError('Password change required', 403),
      };
    }
    if (permission) {
      const effective = ctx.permissions || resolvePermissions(ctx.role, null);
      if (!effective.includes(permission)) {
        return { allowed: false, ctx, response: respondError('Forbidden', 403) };
      }
    }
    if (ctx.authMethod === 'cookie' && isMutation(request.method)) {
      if (!isTrustedOrigin(request) || !(await csrfMatches(request, ctx))) {
        return {
          allowed: false,
          ctx,
          response: respondError('Invalid CSRF token or origin', 403),
        };
      }
    }
    return { allowed: true, ctx, response: null };
  } catch (err) {
    console.error('[AdminSession] guard error:', err);
    return { allowed: false, ctx: null, response: respondError('Internal Server Error', 500) };
  }
}
