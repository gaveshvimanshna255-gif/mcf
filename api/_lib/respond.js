// ============================================================================
// Movie Mania LK — Edge Function Response Utility
// Provides standardized JSON, CORS, and caching responses for Edge Functions.
// ============================================================================

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': 'https://www.moviemanialk.com',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Frontend-Access, X-Verified, X-Admin-Token, X-CSRF-Token',
};

export const CACHE_PRESETS = {
  // Long CDN lifetimes: Fluid CPU is billed per invocation, so serving cached
  // bytes without running the function is the cheapest possible request.
  detail: 'public, s-maxage=7200, stale-while-revalidate=86400',
  // comments / requests: fresh enough, but a burst of visitors shares one run
  feed: 'public, s-maxage=30, stale-while-revalidate=60',
  // TMDB metadata and studio counts hardly ever change
  long: 'public, s-maxage=21600, stale-while-revalidate=86400',
  short: 'public, s-maxage=60, stale-while-revalidate=120',
  list: 'public, s-maxage=900, stale-while-revalidate=86400',
  none: 'no-store, no-cache, must-revalidate, proxy-revalidate',
};

/**
 * Creates a standard JSON response with CORS and optional caching headers.
 */
export function json(data, status = 200, extraHeaders = {}, cachePreset = null) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    ...CORS_HEADERS,
    ...extraHeaders,
  };
  if (cachePreset && CACHE_PRESETS[cachePreset]) {
    headers['Cache-Control'] = CACHE_PRESETS[cachePreset];
    // tagged responses are deleted from the CDN as soon as an admin saves
    if (!['none', 'feed'].includes(cachePreset)) headers['Vercel-Cache-Tag'] = 'catalog';
  }
  return new Response(JSON.stringify(data), {
    status,
    headers,
  });
}

/**
 * Creates a standardized JSON error response.
 */
export function error(message, status = 500, extraHeaders = {}) {
  return json({ error: String(message), status }, status, extraHeaders);
}

/**
 * Handles HTTP OPTIONS preflight requests.
 */
export function handleOptions() {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}
