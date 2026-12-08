// ============================================================================
// Movie Mania LK — Credential helpers (server-side only)
// ============================================================================

const TEMP_PASSWORD_LENGTH = 18;
const ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';

export function randomHex(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Generates a strong one-time password for a newly created staff account. */
export function generateTemporaryPassword(length = TEMP_PASSWORD_LENGTH) {
  const size = Math.max(12, Math.min(32, Number(length) || TEMP_PASSWORD_LENGTH));
  const values = new Uint32Array(size);
  crypto.getRandomValues(values);
  let out = '';
  for (let i = 0; i < size; i++) {
    out += ALPHABET[values[i] % ALPHABET.length];
  }
  // Guarantee character-class coverage for policies that require it.
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digit = '23456789';
  const symbol = '!@#$%^&*';
  const pick = (set) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  out = pick(upper) + pick(lower) + pick(digit) + pick(symbol) + out.slice(4);
  return out;
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function isStrongPassword(password) {
  const value = String(password || '');
  return value.length >= 10 && /[A-Za-z]/.test(value) && /[0-9]/.test(value);
}
