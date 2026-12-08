// ============================================================================
// Movie Mania LK — Firebase Authentication (Identity Toolkit) helpers
//
// Firebase handles password hashing, reset emails and account security.
// Admin accounts are ordinary Firebase Auth users; their staff role lives in
// RTDB under admin/users/{uid}. A self-registered site user has no role record
// and therefore cannot access the admin panel.
// ============================================================================

import { resolveApiKey } from './db.js';

const API_KEY = resolveApiKey();
const IDENTITY_BASE = 'https://identitytoolkit.googleapis.com/v1/accounts';
const SECURETOKEN_BASE = 'https://securetoken.googleapis.com/v1/token';

function endpoint(name) {
  if (!API_KEY) throw new Error('FIREBASE_API_KEY is not configured');
  return `${IDENTITY_BASE}:${name}?key=${encodeURIComponent(API_KEY)}`;
}

function mapFirebaseError(data, status) {
  const info = data && data.error ? data.error : {};
  return {
    ok: false,
    status: Number(info.code || status || 400),
    code: String(info.message || 'AUTH_FAILED'),
    message: friendlyMessage(String(info.message || '')),
    raw: info,
  };
}

function friendlyMessage(code) {
  const messages = {
    EMAIL_NOT_FOUND: 'Incorrect email or password.',
    INVALID_PASSWORD: 'Incorrect email or password.',
    INVALID_EMAIL: 'Enter a valid email address.',
    WEAK_PASSWORD: 'Password must be at least 6 characters.',
    EMAIL_EXISTS: 'An account with this email already exists.',
    TOO_MANY_ATTEMPTS_TRY_LATER:
      'Too many attempts. Please wait a moment and try again.',
    USER_DISABLED: 'This account has been disabled.',
  };
  return messages[code] || 'Authentication failed. Please try again.';
}

async function post(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) return mapFirebaseError(data, res.status);
  return { ok: true, data };
}

export async function signInWithPassword(email, password) {
  return post(endpoint('signInWithPassword'), {
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
    returnSecureToken: true,
  });
}

export async function signUp(email, password) {
  return post(endpoint('signUp'), {
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
    returnSecureToken: true,
  });
}

export async function sendPasswordReset(email) {
  return post(endpoint('sendOobCode'), {
    requestType: 'PASSWORD_RESET',
    email: String(email || '').trim().toLowerCase(),
  });
}

export async function updatePassword(idToken, newPassword) {
  return post(endpoint('update'), {
    idToken,
    password: String(newPassword || ''),
    returnSecureToken: true,
  });
}

export async function refreshIdToken(refreshToken) {
  if (!API_KEY || !refreshToken) return { ok: false, code: 'NO_REFRESH_TOKEN' };
  const res = await fetch(`${SECURETOKEN_BASE}?key=${encodeURIComponent(API_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) return mapFirebaseError(data, res.status);
  return {
    ok: true,
    data: { idToken: data.id_token, refreshToken: data.refresh_token },
  };
}
