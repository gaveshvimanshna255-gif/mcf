// ============================================================================
// Movie Mania LK — Edge Function: Server-side TMDB proxy for admin tools
// Endpoint: /api/admin/tmdb?path=search/multi?query=...
//
// Keeps the TMDB bearer token on the server. Only authenticated admins may
// call it, and only TMDB API paths are allowed (no arbitrary URLs / SSRF).
// ============================================================================

import { json, error, handleOptions } from '../_lib/respond.js';
import { guard } from '../_lib/adminSession.js';

const TMDB_TOKEN = String(process.env.TMDB_TOKEN || '').trim();
const TMDB_BASE = 'https://api.themoviedb.org/3/';
const ALLOWED_PREFIXES = [
  'search/',
  'movie/',
  'tv/',
  'find/',
  'trending/',
  'discover/',
  'configuration',
  'genre/',
];

export const config = {
  runtime: 'edge',
};

function isAllowedPath(path) {
  if (!path || path.length > 800) return false;
  if (path.includes('..') || path.includes('//') || path.includes('#')) return false;
  return ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') {
    return handleOptions();
  }

  if (request.method !== 'GET') {
    return error('Method not allowed', 405);
  }

  const auth = await guard(request, 'catalog.read', (message, status) =>
    error(message, status)
  );
  if (!auth.allowed) return auth.response;

  if (!TMDB_TOKEN) {
    return error('TMDB_TOKEN is not configured on the server', 503);
  }

  const url = new URL(request.url);
  const path = (url.searchParams.get('path') || '').replace(/^\/+/, '');

  if (!isAllowedPath(path)) {
    return error('Invalid TMDB path', 400);
  }

  let target;
  try {
    target = new URL(path, TMDB_BASE);
  } catch (_) {
    return error('Invalid TMDB path', 400);
  }

  if (target.origin !== 'https://api.themoviedb.org') {
    return error('Invalid TMDB path', 400);
  }

  try {
    const res = await fetch(target.toString(), {
      headers: {
        Authorization: `Bearer ${TMDB_TOKEN}`,
        Accept: 'application/json',
      },
    });
    const data = await res.json().catch(() => ({}));
    return json(data, res.status, { 'Cache-Control': 'no-store' });
  } catch (err) {
    return error(err.message || 'TMDB request failed', 502);
  }
}
