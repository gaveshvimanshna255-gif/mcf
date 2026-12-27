// ============================================================================
// Movie Mania LK — Server-side RTDB helpers for the admin/** namespace
//
// All admin auth data lives under `admin/`. These helpers are only imported by
// server-side API routes. Firebase rules must deny direct client access to
// `admin/**` so nobody can read session rows, audit logs, or role records.
// ============================================================================

import { dbJsonUrl } from './db.js';
import { getServerAuthToken } from './serverAuth.js';
import { catalogChanged } from './refresh.js';

function adminPath(path) {
  const clean = String(path || '').replace(/^\/+|\/+$/g, '');
  if (!clean || clean.includes('..') || clean.includes('//')) {
    throw new Error('Invalid admin database path');
  }
  if (!/^[A-Za-z0-9_\-/]+$/.test(clean)) {
    throw new Error('Invalid admin database path');
  }
  return `admin/${clean}`;
}

async function request(path, method = 'GET', body) {
  const serverAuth = await getServerAuthToken();
  const url = dbJsonUrl(adminPath(path), serverAuth ? { auth: serverAuth } : {});
  const res = await fetch(url, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`RTDB ${method} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  if (method === 'DELETE') return null;
  return res.json().catch(() => null);
}

export const rtdb = {
  get: (path) => request(path, 'GET'),
  set: (path, value) => request(path, 'PUT', value),
  update: (path, patch) => request(path, 'PATCH', patch),
  push: (path, value) => request(path, 'POST', value),
  remove: (path) => request(path, 'DELETE'),
};

export async function getAdminUsers() {
  return (await rtdb.get('users')) || {};
}

export async function getAdminUser(uid) {
  return rtdb.get(`users/${uid}`);
}

export async function putAdminUser(uid, value) {
  return rtdb.set(`users/${uid}`, value);
}

export async function patchAdminUser(uid, patch) {
  return rtdb.update(`users/${uid}`, patch);
}

export async function removeAdminUser(uid) {
  return rtdb.remove(`users/${uid}`);
}

export async function getSession(sid) {
  return rtdb.get(`sessions/${sid}`);
}

export async function putSession(sid, value) {
  return rtdb.set(`sessions/${sid}`, value);
}

export async function patchSession(sid, patch) {
  return rtdb.update(`sessions/${sid}`, patch);
}

export async function deleteSession(sid) {
  return rtdb.remove(`sessions/${sid}`);
}

export async function appendAudit(entry) {
  return rtdb.push('audit', entry);
}

// Generic content-path helper (movies/, subtitles/, etc.). Content paths are
// readable by the public site; writes still go through authenticated APIs.
async function contentRequest(path, method = 'GET', body) {
  const clean = String(path || '').replace(/^\/+|\/+$/g, '');
  if (!clean || clean.includes('..') || !/^[A-Za-z0-9_\-/]+$/.test(clean)) {
    throw new Error('Invalid content database path');
  }
  const serverAuth = await getServerAuthToken();
  const res = await fetch(dbJsonUrl(clean, serverAuth ? { auth: serverAuth } : {}), {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`RTDB ${method} failed (${res.status})`);
  const data = method === 'DELETE' ? null : await res.json().catch(() => null);
  // public content changed: show it right away
  if (method !== 'GET' && /^movies(\/|$)/.test(clean)) await catalogChanged(contentDb);
  return data;
}

export const contentDb = {
  get: (path) => contentRequest(path, 'GET'),
  set: (path, value) => contentRequest(path, 'PUT', value),
  update: (path, patch) => contentRequest(path, 'PATCH', patch),
  push: (path, value) => contentRequest(path, 'POST', value),
  remove: (path) => contentRequest(path, 'DELETE'),
};
