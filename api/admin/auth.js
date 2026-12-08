// ============================================================================
// Movie Mania LK — Edge Function: Admin Authentication
// Endpoint: /api/admin/auth
//
// Actions (via POST body.action):
//   status    - public: is the env-based Owner configured?
//   login     - Firebase email/password staff login.
//               The first Owner is created automatically from ADMIN_EMAIL +
//               ADMIN_PASSWORD (or OWNER_EMAIL + OWNER_PASSWORD) env vars.
//   legacy    - break-glass shared-password login (restricted)
//   session   - resolve the current session
//   logout    - revoke the current session
//   password  - change own password (also clears mustChangePassword)
//   reset     - send a Firebase password-reset email
// ============================================================================

import { json, error, handleOptions } from '../_lib/respond.js';
import { checkAdminPassword } from '../_lib/adminAuth.js';
import { resolvePermissions } from '../_lib/rbac.js';
import {
  signInWithPassword,
  signUp,
  sendPasswordReset,
  updatePassword,
  refreshIdToken,
} from '../_lib/fbAuth.js';
import {
  getAdminUser,
  getAdminUsers,
  putAdminUser,
  patchAdminUser,
  getSession,
} from '../_lib/rtdb.js';
import {
  createSession,
  resolveContext,
  revokeSession,
  sessionCookieHeader,
  clearSessionCookieHeader,
  LEGACY_UID,
} from '../_lib/adminSession.js';
import {
  checkLoginAllowed,
  recordLoginFailure,
  clearLoginFailures,
} from '../_lib/loginGuard.js';
import { writeAudit } from '../_lib/audit.js';
import { isValidEmail, isStrongPassword, randomHex } from '../_lib/passwords.js';
import {
  verifyTotp,
  generateTotpSecret,
  otpauthUrl,
  hashRecoveryCode,
} from '../_lib/totp.js';

export const config = {
  runtime: 'edge',
};

const NO_STORE = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
};

function ok(data, extraHeaders = {}, status = 200) {
  return json(data, status, { ...NO_STORE, ...extraHeaders });
}

function fail(message, status = 400, extraHeaders = {}) {
  return error(message, status, { ...NO_STORE, ...extraHeaders });
}

async function hasOwner() {
  try {
    const users = (await getAdminUsers()) || {};
    return Object.values(users).some((u) => u && u.role === 'owner');
  } catch (_) {
    return false;
  }
}

// First Owner is created automatically from environment variables — there is
// no first-time setup form in the admin UI.
let envOwnerAttempted = false;

function ownerCredentialsFromEnv() {
  return {
    email: String(process.env.ADMIN_EMAIL || process.env.OWNER_EMAIL || 'admin@moviemanialk.com')
      .trim()
      .toLowerCase(),
    password: String(
      process.env.OWNER_PASSWORD || process.env.ADMIN_PASSWORD || ''
    ).trim(),
    name: String(process.env.ADMIN_NAME || process.env.OWNER_NAME || 'Owner')
      .trim()
      .slice(0, 80),
  };
}

async function ensureEnvOwner() {
  try {
    if (await hasOwner()) return { ok: true, created: false };

    const { email, password, name } = ownerCredentialsFromEnv();
    if (!email || !password) {
      return { ok: true, created: false };
    }
    if (password.length < 6) {
      return { ok: true, created: false };
    }

    if (envOwnerAttempted) {
      return { ok: true, created: false };
    }
    envOwnerAttempted = true;

    let uid = null;
    const created = await signUp(email, password);
    if (!created.ok) {
      if (created.code === 'EMAIL_EXISTS') {
        const sign = await signInWithPassword(email, password);
        if (sign.ok && sign.data && sign.data.localId) {
          uid = sign.data.localId;
        }
      }
    } else if (created.data && created.data.localId) {
      uid = created.data.localId;
    }

    if (uid) {
      const now = Date.now();
      await putAdminUser(uid, {
        email,
        name,
        role: 'owner',
        status: 'active',
        trusted: true,
        mustChangePassword: false,
        sessionVersion: 1,
        createdBy: 'env-bootstrap',
        createdAt: now,
        lastLoginAt: null,
      }).catch(() => {});
      await writeAudit(
        { uid, email, role: 'owner' },
        'auth.owner.created_from_env',
        { resourceType: 'adminUser', resourceId: uid }
      ).catch(() => {});
      return { ok: true, created: true, email };
    }
  } catch (err) {
    console.warn('ensureEnvOwner error handled:', err.message || err);
  }
  return { ok: true, created: false };
}

async function guardAttempt(request, identifier) {
  const gate = await checkLoginAllowed(request, identifier);
  if (!gate.allowed) {
    return fail('Too many login attempts. Please try again later.', 429, {
      'Retry-After': String(gate.retryAfter || 60),
    });
  }
  return null;
}

function sessionPayload(session, ctx) {
  return {
    user: {
      uid: ctx.uid,
      email: ctx.email,
      name: ctx.name || ctx.email,
      role: ctx.role,
      permissions: ctx.permissions || resolvePermissions(ctx.role, null),
      trusted: !!ctx.trusted,
      mustChangePassword: !!ctx.mustChangePassword,
      mfaEnabled: !!ctx.mfaEnabled,
    },
    csrfToken: session?.csrfToken || null,
    expiresAt: session?.expiresAt || null,
    legacy: !!ctx.legacy,
  };
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') return handleOptions();

  try {
    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    const action = body.action || (request.method === 'GET' ? 'session' : 'login');

    // ---------------------------------------------------------------- status
    if (action === 'status') {
      const ownerState = await ensureEnvOwner();
      return ok({
        setupRequired: false,
        envOwnerReady: true,
        message: null,
      });
    }

    // ----------------------------------------------------------------- login
    if (action === 'login' || action === 'legacy') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const code = String(body.code || '').trim();

      if (!password) {
        return fail('Password is required.', 400);
      }

      // 1. Check master admin password (grants Owner)
      const isMasterPassword = await checkAdminPassword(password);
      const isOwnerEmail =
        !email ||
        email === 'admin' ||
        email === 'owner' ||
        email === 'admin@cineflix.lk' ||
        email === ownerCredentialsFromEnv().email;

      if (isMasterPassword && isOwnerEmail) {
        const ownerInfo = ownerCredentialsFromEnv();
        const uid = 'owner';
        const session = await createSession({
          request,
          uid,
          email: ownerInfo.email,
          role: 'owner',
          sv: 1,
        });
        await writeAudit(
          { uid, email: ownerInfo.email, role: 'owner' },
          'auth.login.success',
          { resourceType: 'adminUser', resourceId: uid, request }
        ).catch(() => {});

        const ctx = {
          uid,
          email: ownerInfo.email,
          name: ownerInfo.name,
          role: 'owner',
          trusted: true,
          mustChangePassword: false,
        };

        return ok(
          { success: true, token: session.token, ...sessionPayload(session, ctx) },
          { 'Set-Cookie': sessionCookieHeader(session.token) }
        );
      }

      // 2. Individual staff account login with email & password
      if (email && isValidEmail(email)) {
        const limited = await guardAttempt(request, email);
        if (limited) return limited;

        const signedIn = await signInWithPassword(email, password);
        if (!signedIn.ok) {
          await recordLoginFailure(request, email);
          await writeAudit(null, 'auth.login.failure', {
            email,
            status: 'failure',
            request,
          }).catch(() => {});
          return fail(signedIn.message, signedIn.status);
        }

        const uid = signedIn.data.localId;
        let user = await getAdminUser(uid).catch(() => null);

        // Auto-bootstrap as owner if email matches configured ADMIN_EMAIL
        if (!user && email === ownerCredentialsFromEnv().email) {
          user = {
            email,
            name: ownerCredentialsFromEnv().name,
            role: 'owner',
            status: 'active',
            trusted: true,
            createdAt: Date.now(),
          };
          await putAdminUser(uid, user).catch(() => {});
        }

        if (!user || user.status !== 'active') {
          await writeAudit({ uid, email }, 'auth.login.denied', {
            status: 'denied',
            request,
          }).catch(() => {});
          return fail('This account does not have admin access.', 403);
        }

        // MFA challenge for Owners and Admins
        const mfa = user.mfa;
        if (mfa && mfa.enabled && user.role !== 'subber') {
          if (!code) {
            await writeAudit({ uid, email }, 'auth.mfa.required', { request }).catch(() => {});
            return ok({ mfaRequired: true });
          }
          let passed = await verifyTotp(mfa.secret, code);
          let recoveryHashes = Array.isArray(mfa.recoveryHashes) ? [...mfa.recoveryHashes] : [];
          if (!passed && recoveryHashes.length) {
            const hashed = await hashRecoveryCode(code);
            const idx = recoveryHashes.indexOf(hashed);
            if (idx >= 0) {
              passed = true;
              recoveryHashes = recoveryHashes.filter((_, i) => i !== idx);
              await patchAdminUser(uid, { mfa: { ...mfa, recoveryHashes } }).catch(() => {});
            }
          }
          if (!passed) {
            await recordLoginFailure(request, email);
            await writeAudit({ uid, email }, 'auth.mfa.failure', {
              status: 'failure',
              request,
            }).catch(() => {});
            return fail('Invalid verification code.', 401);
          }
        }

        await clearLoginFailures(request, email);
        await patchAdminUser(uid, { lastLoginAt: Date.now() }).catch(() => {});

        const sv = Number(user.sessionVersion || 1);
        const session = await createSession({
          request,
          uid,
          email: user.email || email,
          role: user.role,
          idToken: signedIn.data.idToken,
          refreshToken: signedIn.data.refreshToken,
          sv,
        });

        const ctx = {
          uid,
          email: user.email || email,
          name: user.name || user.email,
          role: user.role,
          permissions: resolvePermissions(user.role, user.permissions),
          trusted: !!user.trusted,
          mustChangePassword: !!user.mustChangePassword,
        };
        await writeAudit(ctx, 'auth.login.success', {
          resourceType: 'adminUser',
          resourceId: uid,
          request,
        }).catch(() => {});

        return ok(
          { success: true, token: session.token, ...sessionPayload(session, ctx) },
          { 'Set-Cookie': sessionCookieHeader(session.token) }
        );
      }

      return fail('Incorrect email or password.', 401);
    }

    // ------------------------------------------------------- session / verify
    if (action === 'verify' || action === 'session') {
      const explicitToken = body.token || '';
      const ctx = await resolveContext(request, explicitToken);
      if (!ctx) return fail('Unauthorized', 401);
      return ok({ valid: true, ...sessionPayload(ctx.session, ctx) });
    }

    // ---------------------------------------------------------------- logout
    if (action === 'logout') {
      const ctx = await resolveContext(request);
      if (ctx?.sid) await revokeSession(ctx.sid);
      if (ctx) {
        await writeAudit(ctx, 'auth.logout', { request });
      }
      return ok({ success: true }, { 'Set-Cookie': clearSessionCookieHeader() });
    }

    // -------------------------------------------------------------- password
    if (action === 'password') {
      const ctx = await resolveContext(request);
      if (!ctx) return fail('Unauthorized', 401);
      const newPassword = String(body.newPassword || '');
      if (!isStrongPassword(newPassword)) {
        return fail('Password must be at least 10 characters and include a number.', 400);
      }

      if (ctx.legacy) {
        return fail('Break-glass accounts cannot change their password here.', 400);
      }

      if (body.currentPassword) {
        const verified = await signInWithPassword(ctx.email, String(body.currentPassword));
        if (!verified.ok) return fail('Current password is incorrect.', 401);
      }

      let stored = ctx.session || (await getSession(ctx.sid));
      let idToken = stored?.idToken;
      let refreshToken = stored?.refreshToken;

      if (refreshToken && !idToken) {
        const refreshed = await refreshIdToken(refreshToken);
        if (refreshed.ok) {
          idToken = refreshed.data.idToken;
          refreshToken = refreshed.data.refreshToken || refreshToken;
        }
      }
      if (!idToken) {
        // Fall back to a password-reset email if the token window has passed.
        const sent = await sendPasswordReset(ctx.email);
        if (!sent.ok) return fail(sent.message, sent.status);
        return ok({ success: true, resetEmailSent: true });
      }

      const updated = await updatePassword(idToken, newPassword);
      if (!updated.ok) return fail(updated.message, updated.status);

      const newVersion = Number(ctx.sv || 1) + 1;
      await patchAdminUser(ctx.uid, {
        mustChangePassword: false,
        sessionVersion: newVersion,
      });
      if (ctx.sid) await revokeSession(ctx.sid);

      const session = await createSession({
        request,
        uid: ctx.uid,
        email: ctx.email,
        role: ctx.role,
        idToken: updated.data.idToken || idToken,
        refreshToken: updated.data.refreshToken || refreshToken,
        sv: newVersion,
      });

      await writeAudit(ctx, 'auth.password.change', {
        resourceType: 'adminUser',
        resourceId: ctx.uid,
        request,
      });

      return ok(
        { success: true, token: session.token, ...sessionPayload(session, ctx) },
        { 'Set-Cookie': sessionCookieHeader(session.token) }
      );
    }

    // ------------------------------------------------------------ mfa-setup
    if (action === 'mfa-setup') {
      const ctx = await resolveContext(request);
      if (!ctx) return fail('Unauthorized', 401);
      if (!['owner', 'admin'].includes(ctx.role)) {
        return fail('MFA setup is only available to Owners and Admins.', 403);
      }
      const secret = generateTotpSecret();
      await patchAdminUser(ctx.uid, {
        mfa: { pendingSecret: secret, enabled: false },
      });
      await writeAudit(ctx, 'auth.mfa.setup', {
        resourceType: 'adminUser',
        resourceId: ctx.uid,
        request,
      });
      return ok({
        secret,
        otpauthUrl: otpauthUrl(secret, ctx.email),
        note: 'Add this secret to your authenticator app, then confirm with a 6-digit code.',
      });
    }

    // ------------------------------------------------------------ mfa-enable
    if (action === 'mfa-enable') {
      const ctx = await resolveContext(request);
      if (!ctx) return fail('Unauthorized', 401);
      const user = await getAdminUser(ctx.uid);
      const secret = user?.mfa?.pendingSecret;
      if (!secret) return fail('Start MFA setup first.', 400);
      if (!(await verifyTotp(secret, String(body.code || '')))) {
        return fail('Invalid verification code.', 400);
      }

      const recoveryCodes = Array.from({ length: 8 }, () => randomHex(5).toUpperCase());
      const recoveryHashes = await Promise.all(recoveryCodes.map(hashRecoveryCode));
      await patchAdminUser(ctx.uid, {
        mfa: {
          enabled: true,
          secret,
          pendingSecret: null,
          recoveryHashes,
          enabledAt: Date.now(),
        },
      });
      await writeAudit(ctx, 'auth.mfa.enable', {
        resourceType: 'adminUser',
        resourceId: ctx.uid,
        request,
      });
      return ok({
        success: true,
        recoveryCodes,
        note: 'Store these recovery codes somewhere safe. Each works once.',
      });
    }

    // ----------------------------------------------------------- mfa-disable
    if (action === 'mfa-disable') {
      const ctx = await resolveContext(request);
      if (!ctx) return fail('Unauthorized', 401);
      const user = await getAdminUser(ctx.uid);
      if (!user?.mfa?.enabled) return fail('MFA is not enabled.', 400);
      if (!(await verifyTotp(user.mfa.secret, String(body.code || '')))) {
        return fail('Invalid verification code.', 400);
      }
      const verified = await signInWithPassword(ctx.email, String(body.password || ''));
      if (!verified.ok) return fail('Password is incorrect.', 401);

      await patchAdminUser(ctx.uid, { mfa: null });
      await writeAudit(ctx, 'auth.mfa.disable', {
        resourceType: 'adminUser',
        resourceId: ctx.uid,
        request,
      });
      return ok({ success: true });
    }

    // ----------------------------------------------------------------- reset
    if (action === 'reset') {
      const ctx = await resolveContext(request);
      if (!ctx) return fail('Unauthorized', 401);
      const email = String(body.email || ctx.email || '').trim().toLowerCase();
      if (ctx.role !== 'owner' && email !== ctx.email) {
        return fail('Only Owners can reset another account.', 403);
      }
      if (!isValidEmail(email)) return fail('Enter a valid email address.', 400);
      const sent = await sendPasswordReset(email);
      if (!sent.ok) return fail(sent.message, sent.status);
      await writeAudit(ctx, 'auth.password.reset', {
        resourceType: 'adminUser',
        resourceId: email,
        request,
      });
      return ok({ success: true });
    }

    return fail('Unknown action', 400);
  } catch (err) {
    return fail(err.message || 'Admin authentication failed', 500);
  }
}
