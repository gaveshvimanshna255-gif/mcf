// ============================================================================
// Movie Mania LK — Login rate limiting / lockout
//
// Best-effort persistent counters in Firebase RTDB, with an in-memory fallback
// for the current Edge isolate. The goal is to make password guessing
// expensive without locking the owner out when RTDB is temporarily unavailable.
// ============================================================================

import { dbJsonUrl } from './db.js';
import { getServerAuthToken } from './serverAuth.js';

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCK_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILURES = 5;
const HOUR_MS = 60 * 60 * 1000;
const MAX_HOUR_FAILURES = 20;
const MEMORY = new Map();
const MEMORY_MAX = 500;

function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0].trim();
  return (
    first ||
    request.headers.get('x-real-ip') ||
    request.headers.get('cf-connecting-ip') ||
    'unknown'
  );
}

async function hashedKey(request, identifier) {
  const raw = `${clientIp(request)}|${String(identifier || '').toLowerCase()}`;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(raw)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function remember(key, record) {
  if (MEMORY.size >= MEMORY_MAX) {
    const oldest = MEMORY.keys().next().value;
    if (oldest) MEMORY.delete(oldest);
  }
  MEMORY.set(key, record);
}

async function securityUrl(key) {
  const auth = await getServerAuthToken();
  return dbJsonUrl(`adminSecurity/loginAttempts/${key}`, auth ? { auth } : {});
}

async function readRecord(key) {
  try {
    const res = await fetch(await securityUrl(key), {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && typeof data === 'object' ? data : null;
  } catch (_) {
    return null;
  }
}

async function writeRecord(key, record) {
  try {
    await fetch(await securityUrl(key), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
  } catch (_) {
    // Memory fallback still applies for this isolate.
  }
}

async function deleteRecord(key) {
  try {
    await fetch(await securityUrl(key), {
      method: 'DELETE',
    });
  } catch (_) {}
}

function normalize(record, now) {
  const rec = { ...(record || {}) };
  if (!rec.windowStart || now - rec.windowStart > WINDOW_MS) {
    rec.windowStart = now;
    rec.count = 0;
  }
  if (!rec.hourStart || now - rec.hourStart > HOUR_MS) {
    rec.hourStart = now;
    rec.hourCount = 0;
  }
  return rec;
}

/**
 * @returns {Promise<{ allowed: boolean, retryAfter?: number }>}
 */
export async function checkLoginAllowed(request, identifier = '') {
  const key = await hashedKey(request, identifier);
  const now = Date.now();
  const stored = (await readRecord(key)) || MEMORY.get(key) || {};
  const rec = normalize(stored, now);

  if (rec.lockedUntil && rec.lockedUntil > now) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
    };
  }

  if ((rec.count || 0) >= MAX_FAILURES) {
    rec.lockedUntil = now + LOCK_MS;
    remember(key, rec);
    await writeRecord(key, rec);
    return { allowed: false, retryAfter: Math.ceil(LOCK_MS / 1000) };
  }

  if ((rec.hourCount || 0) >= MAX_HOUR_FAILURES) {
    rec.lockedUntil = now + HOUR_MS;
    remember(key, rec);
    await writeRecord(key, rec);
    return { allowed: false, retryAfter: Math.ceil(HOUR_MS / 1000) };
  }

  return { allowed: true };
}

export async function recordLoginFailure(request, identifier = '') {
  const key = await hashedKey(request, identifier);
  const now = Date.now();
  const stored = (await readRecord(key)) || MEMORY.get(key) || {};
  const rec = normalize(stored, now);

  rec.count = (rec.count || 0) + 1;
  rec.hourCount = (rec.hourCount || 0) + 1;
  rec.lastAt = now;

  if (rec.count >= MAX_FAILURES) {
    rec.lockedUntil = now + LOCK_MS;
  }
  if (rec.hourCount >= MAX_HOUR_FAILURES) {
    rec.lockedUntil = Math.max(rec.lockedUntil || 0, now + HOUR_MS);
  }

  remember(key, rec);
  await writeRecord(key, rec);
}

export async function clearLoginFailures(request, identifier = '') {
  const key = await hashedKey(request, identifier);
  MEMORY.delete(key);
  await deleteRecord(key);
}
