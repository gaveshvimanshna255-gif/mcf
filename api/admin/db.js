// ============================================================================
// Movie Mania LK — Edge Function: Secure Admin Database Proxy
// Endpoint: /api/admin/db?path=...
// Proxies Realtime Database operations server-side after verifying admin token.
// ============================================================================

import { json, error, handleOptions } from '../_lib/respond.js';
import { guard } from '../_lib/adminSession.js';
import { resolveDbUrl, resolveApiKey } from '../_lib/db.js';
import { contentDb } from '../_lib/rtdb.js';
import { catalogChanged } from '../_lib/refresh.js';

const FIREBASE_DB_URL = resolveDbUrl();
const FIREBASE_API_KEY = resolveApiKey();

// Only the content areas the admin dashboard actually uses are reachable
// through this proxy. Security-sensitive paths are explicitly denied.
const ALLOWED_ROOTS = new Set([
  'movies',
  'comments',
  'requests',
  'reports',
  'analytics',
  'users',
  'settings',
  'notifications',
]);
const DENIED_ROOTS = new Set(['admin', 'adminSecurity']);
const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'PUT', 'POST', 'PATCH', 'DELETE']);

function isSafePath(path) {
  if (!path || path.length > 500) return false;
  if (path.includes('..') || path.includes('//')) return false;
  if (!/^[A-Za-z0-9_\-/.]+$/.test(path)) return false;
  return true;
}

function isAllowedPath(path, method) {
  if (!isSafePath(path)) return false;
  const root = path.split('/')[0];
  if (DENIED_ROOTS.has(root)) return false;
  if (!ALLOWED_ROOTS.has(root)) return false;
  return ALLOWED_METHODS.has(method);
}

function permissionFor(root, method) {
  const write = ['PUT', 'POST', 'PATCH', 'DELETE'].includes(method);
  if (method === 'DELETE' && root === 'movies') return 'catalog.delete';
  switch (root) {
    case 'movies':
      return write ? 'catalog.write' : 'catalog.read';
    case 'comments':
    case 'requests':
    case 'reports':
      return write ? 'moderation.write' : 'moderation.read';
    case 'users':
      return write ? 'users.write' : 'users.read';
    case 'analytics':
      return 'analytics.view';
    case 'settings':
    case 'notifications':
      return write ? 'settings.write' : 'settings.read';
    default:
      return null;
  }
}

export const config = {
  runtime: 'edge',
};

export default async function handler(request) {
  if (request.method === 'OPTIONS') {
    return handleOptions();
  }

  // 1. Extract path & query parameters
  const url = new URL(request.url);
  const rawPath = url.searchParams.get('path') || '';
  const cleanPath = rawPath.replace(/^\/+|\/+$/g, '').replace(/\.json$/i, '');

  if (!cleanPath) {
    return error('Missing path parameter', 400);
  }

  if (!isAllowedPath(cleanPath, request.method)) {
    return error('Forbidden database path', 403);
  }

  // 2. Authorize against the permission that matches this path + method.
  const permission = permissionFor(cleanPath.split('/')[0], request.method);
  if (!permission) {
    return error('Forbidden database path', 403);
  }
  const auth = await guard(request, permission, (message, status) =>
    error(message, status, { 'Cache-Control': 'no-store' })
  );
  if (!auth.allowed) return auth.response;

  // Publishing is Owner-only. Admins must use /api/admin/movie-submissions so
  // the change can be reviewed before it reaches the public catalog.
  const root = cleanPath.split('/')[0];
  if (
    root === 'movies' &&
    ['PUT', 'POST', 'PATCH', 'DELETE'].includes(request.method) &&
    !(auth.ctx.permissions || []).includes('catalog.publish')
  ) {
    return error(
      'Movie changes must be submitted for approval.',
      403,
      { 'Cache-Control': 'no-store' }
    );
  }

  // The generic proxy is not scoped to subtitle fields. Subbers must use the
  // dedicated subtitle endpoints introduced in Phase 3.
  if (auth.ctx.role === 'subber') {
    const isAllowedSubberRead = request.method === 'GET' && (cleanPath.startsWith('movies') || cleanPath.startsWith('analytics'));
    if (!isAllowedSubberRead) {
      return error('Forbidden: use the subtitle workspace for uploads', 403, {
        'Cache-Control': 'no-store',
      });
    }
  }

  // Build target Firebase URL
  const targetUrl = new URL(`${FIREBASE_DB_URL}/${cleanPath}.json`);
  if (FIREBASE_API_KEY) {
    targetUrl.searchParams.set('key', FIREBASE_API_KEY);
  }

  // Forward optional query parameters (orderBy, limitToLast, limitToFirst, startAt, endAt, equalTo)
  const allowedQueryParams = [
    'orderBy',
    'limitToLast',
    'limitToFirst',
    'startAt',
    'endAt',
    'equalTo',
    'shallow',
  ];
  for (const q of allowedQueryParams) {
    const val = url.searchParams.get(q);
    if (val !== null) {
      targetUrl.searchParams.set(q, val);
    }
  }

  try {
    const method = request.method;
    let fetchOptions = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };

    if (method === 'PUT' || method === 'POST' || method === 'PATCH') {
      const bodyText = await request.text();
      fetchOptions.body = bodyText;
    }

    const res = await fetch(targetUrl.toString(), fetchOptions);
    const data = await res.json().catch(() => null);

    // movie or site setting saved: drop cached pages so visitors see it now
    if (res.ok && method !== 'GET' && method !== 'HEAD' && ['movies', 'settings'].includes(root)) {
      await catalogChanged(contentDb);
    }

    return json(data, res.status, { 'Cache-Control': 'no-store' });
  } catch (err) {
    return error(err.message || 'Database proxy operation failed', 500, {
      'Cache-Control': 'no-store',
    });
  }
}

