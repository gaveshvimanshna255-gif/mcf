// ============================================================================
// Movie Mania LK — Append-only admin audit log
//
// Every auth event and every mutation must write one entry. The API exposes
// only read/export (Owner), never update or delete.
// ============================================================================

import { appendAudit } from './rtdb.js';
import { randomHex } from './passwords.js';

const SENSITIVE_KEYS = /pass(word)?|token|secret|key|authorization|cookie|otp|recovery/i;

function redact(value, depth = 0) {
  if (depth > 5) return '[truncated]';
  if (value == null) return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (typeof value !== 'object') return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE_KEYS.test(k) ? '[redacted]' : redact(v, depth + 1);
  }
  return out;
}

function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  return (
    forwarded.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    request.headers.get('cf-connecting-ip') ||
    'unknown'
  );
}

/**
 * @param {object|null} ctx  admin session context (may be null for failed logins)
 * @param {string} action    e.g. 'auth.login.success', 'team.create'
 * @param {object} options   { resourceType, resourceId, status, metadata, request }
 */
export async function writeAudit(ctx, action, options = {}) {
  const request = options.request;
  const entry = {
    id: randomHex(12),
    action: String(action || 'unknown'),
    actorUid: ctx?.uid || null,
    actorEmail: ctx?.email || options.email || null,
    actorRole: ctx?.role || null,
    resourceType: options.resourceType || null,
    resourceId: options.resourceId ? String(options.resourceId) : null,
    status: options.status || 'success',
    metadata: redact(options.metadata || {}),
    ip: request ? clientIp(request) : 'unknown',
    userAgent: request
      ? String(request.headers.get('user-agent') || '').slice(0, 300)
      : '',
    requestId: request ? request.headers.get('x-request-id') || randomHex(8) : randomHex(8),
    createdAt: Date.now(),
  };
  try {
    await appendAudit(entry);
  } catch (err) {
    // Auditing must never leak secrets or take down the primary operation,
    // but it should be loud enough to spot in logs.
    console.error('AUDIT WRITE FAILED', action, err.message);
  }
  return entry;
}
