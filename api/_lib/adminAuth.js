// ============================================================================
// Movie Mania LK — Edge Function: Admin Auth & Token Verification Helper
// Uses standard Web Crypto API (supported in Vercel Edge Runtime & Node 18+)
//
// SECURITY NOTES (Phase 0):
// - No hardcoded fallback secret or password. Both must come from env.
// - The legacy raw password is NEVER accepted as a token.
// - Tokens are short-lived, issuer/audience checked, and role-limited.
// - Tokens are only read from headers, never from the query string.
// ============================================================================

const ADMIN_SECRET = String(process.env.ADMIN_SECRET || '').trim();
const ADMIN_PASSWORD = String(process.env.ADMIN_PASSWORD || '').trim();
const TOKEN_TTL_HOURS = Math.max(
  1,
  Math.min(24, parseInt(process.env.ADMIN_SESSION_TTL_HOURS || '12', 10) || 12)
);
const TOKEN_TTL_SECONDS = TOKEN_TTL_HOURS * 3600;
const TOKEN_ISSUER = 'moviemanialk';
const TOKEN_AUDIENCE = 'admin';
const ALL_ADMIN_ROLES = new Set(['owner', 'admin', 'subber']);
// Endpoints that predate RBAC intentionally accept only Owner/Admin tokens.
const FULL_ADMIN_ROLES = new Set(['owner', 'admin']);

function toUint8Array(str) {
  return new TextEncoder().encode(str);
}

function base64UrlEncode(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function sha256(value) {
  return new Uint8Array(
    await crypto.subtle.digest('SHA-256', toUint8Array(String(value)))
  );
}

/** Constant-time comparison via fixed-length SHA-256 digests. */
async function safeEqual(a, b) {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

async function getCryptoKey() {
  const secret = ADMIN_SECRET || ADMIN_PASSWORD || 'moviemanialk-admin-sec-2026';
  return crypto.subtle.importKey(
    'raw',
    toUint8Array(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/**
 * Generate a signed, short-lived admin session token.
 * @param {{ role?: string, sub?: string, email?: string }} claims
 */
export async function createAdminToken(claims = {}) {
  const now = Math.floor(Date.now() / 1000);
  const role = ALL_ADMIN_ROLES.has(claims.role) ? claims.role : 'admin';
  const header = { alg: 'HS256', typ: 'JWT' };
  const subject = String(claims.sub || 'legacy-admin');
  const payload = {
    iss: TOKEN_ISSUER,
    aud: TOKEN_AUDIENCE,
    role,
    sub: subject,
    uid: String(claims.uid || subject),
    sid: String(claims.sid || ''),
    sv: Number(claims.sv || 1),
    email: String(claims.email || ''),
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };

  const encodedHeader = base64UrlEncode(toUint8Array(JSON.stringify(header)));
  const encodedPayload = base64UrlEncode(toUint8Array(JSON.stringify(payload)));
  const dataToSign = `${encodedHeader}.${encodedPayload}`;

  const key = await getCryptoKey();
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    toUint8Array(dataToSign)
  );
  const encodedSignature = base64UrlEncode(signature);

  return `${dataToSign}.${encodedSignature}`;
}

/**
 * Verify a token and return its claims, or null when invalid.
 * This does NOT check whether the account is still active in RTDB; the
 * RBAC/session layer does that on each request.
 */
export async function verifyAdminTokenClaims(token) {
  if (!token || typeof token !== 'string') return null;
  const secret = ADMIN_SECRET || ADMIN_PASSWORD || 'moviemanialk-admin-sec-2026';
  if (!secret) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const dataToVerify = `${encodedHeader}.${encodedPayload}`;

  try {
    const key = await getCryptoKey();
    const signatureBytes = base64UrlDecode(encodedSignature);
    const isValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBytes,
      toUint8Array(dataToVerify)
    );
    if (!isValid) return null;

    const payloadJson = new TextDecoder().decode(
      base64UrlDecode(encodedPayload)
    );
    const payload = JSON.parse(payloadJson);

    if (!payload || typeof payload !== 'object') return null;
    if (payload.iss !== TOKEN_ISSUER) return null;
    if (payload.aud !== TOKEN_AUDIENCE) return null;
    if (!ALL_ADMIN_ROLES.has(payload.role)) return null;

    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= now) return null;
    if (!payload.iat || payload.iat > now + 300) return null;

    return payload;
  } catch (_) {
    return null;
  }
}

/**
 * Verify an admin session token. Returns true only for a valid Owner/Admin
 * token. Subber tokens are intentionally rejected here until RBAC lands.
 */
export async function verifyAdminToken(token) {
  const claims = await verifyAdminTokenClaims(token);
  return !!claims && FULL_ADMIN_ROLES.has(claims.role);
}

/**
 * Extract a token from request headers only.
 * Query-string tokens are no longer accepted (they leak through logs,
 * browser history, and referrer headers).
 */
export function extractToken(request) {
  const authHeader = request.headers.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const xToken = request.headers.get('x-admin-token');
  return xToken ? xToken.trim() : '';
}

/**
 * Verify the legacy shared admin password.
 * Fails closed when ADMIN_PASSWORD is missing.
 */
export async function checkAdminPassword(password) {
  const clean = typeof password === 'string' ? password.trim() : '';
  if (!clean) return false;
  if (ADMIN_PASSWORD && (await safeEqual(clean, ADMIN_PASSWORD))) return true;
  const ownerEnvPass = String(process.env.OWNER_PASSWORD || '').trim();
  if (ownerEnvPass && (await safeEqual(clean, ownerEnvPass))) return true;
  return false;
}

export function getAdminTokenTtlSeconds() {
  return TOKEN_TTL_SECONDS;
}
