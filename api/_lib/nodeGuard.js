// ============================================================================
// Adapter that lets Node-runtime admin endpoints use the shared session/RBAC
// guard (which is written against the Web Request/Headers API).
// ============================================================================

import { guard } from './adminSession.js';

export function toWebRequest(req) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers || {})) {
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, String(item));
    } else if (value !== undefined && value !== null) {
      headers.set(key, String(value));
    }
  }
  const host = headers.get('host') || 'localhost';
  return new Request(new URL(req.url || '/', `https://${host}`).toString(), {
    method: req.method || 'GET',
    headers,
  });
}

/**
 * @returns {Promise<object|null>} authorization context, or null when the
 * response has already been sent (401/403).
 */
export async function guardNode(req, permission, sendJson) {
  const auth = await guard(toWebRequest(req), permission, (message, status) => {
    sendJson(status, { error: message });
    return null;
  });
  return auth.allowed ? auth.ctx : null;
}
