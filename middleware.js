// ============================================================================
// Movie Mania LK — Admin page gate (Vercel Edge Middleware)
//
// Runs before static admin pages are served. The login page stays public;
// every other /admin/* page requires a valid signed session cookie.
// API routes perform the full server-side RBAC check themselves.
// `next()` from @vercel/edge tells Vercel to continue to the static file.
// ============================================================================

import { next } from '@vercel/edge';
import { verifyAdminTokenClaims } from './api/_lib/adminAuth.js';

const SESSION_COOKIE = '__Host-mm_admin';

function readCookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return '';
}

function isLoginPage(pathname) {
  return (
    pathname === '/admin' ||
    pathname === '/admin/' ||
    pathname === '/admin/index.html'
  );
}

export default async function middleware(request) {
  const { pathname } = new URL(request.url);
  if (isLoginPage(pathname)) return next();

  const token = readCookie(request, SESSION_COOKIE);
  const claims = token ? await verifyAdminTokenClaims(token) : null;

  if (!claims) {
    const loginUrl = new URL('/admin/', request.url);
    loginUrl.searchParams.set('next', pathname);
    return new Response(null, {
      status: 302,
      headers: {
        Location: loginUrl.toString(),
        'Cache-Control': 'no-store',
      },
    });
  }

  return next();
}

export const config = {
  matcher: ['/admin/:path*'],
};
