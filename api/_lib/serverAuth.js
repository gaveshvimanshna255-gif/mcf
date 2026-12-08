// ============================================================================
// Server-only Firebase identity for admin/** RTDB writes
//
// Firebase RTDB rules are the real access control. The public web API key must
// not be able to read roles, sessions, or audit logs. A dedicated Firebase
// Auth account (credentials stored in Vercel env) signs in here, and its
// idToken is passed as the `auth` query parameter on every admin/** request.
//
// Rules template (replace the uid with the server account's localId):
//   "admin": {
//     ".read":  "auth != null && auth.uid == '<SERVER_UID>'",
//     ".write": "auth != null && auth.uid == '<SERVER_UID>'"
//   },
//   "adminSecurity": { same }
// ============================================================================

import { signInWithPassword } from './fbAuth.js';

const EMAIL = String(process.env.FIREBASE_SERVER_EMAIL || '').trim().toLowerCase();
const PASSWORD = String(process.env.FIREBASE_SERVER_PASSWORD || '');
let cached = null;

export async function getServerAuthToken() {
  if (!EMAIL || !PASSWORD) return '';
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;

  const result = await signInWithPassword(EMAIL, PASSWORD);
  if (!result.ok) {
    console.error('Server Firebase sign-in failed:', result.code);
    return '';
  }
  cached = {
    token: result.data.idToken,
    expiresAt: Date.now() + 50 * 60 * 1000, // Firebase idTokens last ~1 hour
  };
  return cached.token;
}
