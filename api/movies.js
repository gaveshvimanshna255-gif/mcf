// ============================================================================
// Movie Mania LK — Edge Function: Movies & Shows Catalog API
// Endpoint: /api/movies?type=...&genre=...&limit=...
// ============================================================================

import { json, error, handleOptions } from './_lib/respond.js';
import { getAllMovies, getRecentMovies, getCatalogCount, prepareCatalog } from './_lib/firebase.js';
import { normalizeSeasons, genreList } from './_lib/normalize.js';
import { getStudioKeys, STUDIO_SLUGS } from './_lib/studios.js';

export const config = {
  runtime: 'edge',
};

// Latest episode of a series (season number, episode number, still image) for the homepage Episodes row
function lastEpOf(m) {
  const ss = Array.isArray(m.seasons) ? m.seasons : [];
  for (let i = ss.length - 1; i >= 0; i--) {
    const eps = Array.isArray(ss[i] && ss[i].episodes) ? ss[i].episodes : [];
    if (eps.length) {
      const e = eps[eps.length - 1] || {};
      return { s: ss[i].season || i + 1, e: e.ep || eps.length, img: e.img || '' };
    }
  }
  return undefined;
}

const TV_TYPES = new Set(['tv', 'series', 'tv-series', 'tvseries', 'tvshows', 'tv_shows', 'tv-shows', 'tv show', 'tvshow', 'show', 'tv shows']);
const slugify = (s) => (s || '').toLowerCase().replace(/[^a-z0-9+]+/g, '');

function genreMatcher(g, studio) {
  const normG = slugify(g);
  return (m) => {
    const kind = TV_TYPES.has(String(m.type || '').trim().toLowerCase()) ? 'tv' : 'movie';
    if (m.tmdbId && studio.has(`${kind}:${m.tmdbId}`)) return true;
    return genreList(m).some((item) => {
      const li = item.toLowerCase();
      const normLi = slugify(item);
      // exact match (back-compat)
      if (li === g) return true;
      // alias: scifi matches "sci-fi", "science fiction", "sci-fi & fantasy"
      if (normG === 'scifi' && (normLi.includes('sci') && normLi.includes('fi'))) return true;
      if (normG === '18+' || normG === '18') return li === '18+';
      // slug match (handles "action & adventure" slug forms) + partial contains
      if (normLi === normG) return true;
      return normLi.includes(normG) || normG.includes(normLi);
    });
  };
}

async function studioSummary() {
  const list = prepareCatalog(await getAllMovies());
  const out = {};
  // one studio at a time, to stay under TMDB's rate limit
  for (const slug of [...STUDIO_SLUGS, 'vivamax']) {
    const found = list.filter(genreMatcher(slug, await getStudioKeys(slug)));
    const newest = slug === 'vivamax' ? null : found[0];
    out[slug] = { total: found.length, backdrop: (newest && (newest.backdrop || newest.poster)) || '' };
  }
  return out;
}

export default async function handler(request) {
  // Security: Block direct browser/API access — require custom header
  const customHeader = request.headers.get('X-Frontend-Access');
  if (customHeader !== 'true') {
    return error('Not found', 404);
  }

  if (request.method === 'OPTIONS') {
    return handleOptions();
  }

  if (request.method !== 'GET') {
    return error('Method not allowed', 405);
  }

  try {
    const url = new URL(request.url);
    const type = url.searchParams.get('type');
    const genre = url.searchParams.get('genre');
    const region = (url.searchParams.get('region') || '').trim().toLowerCase();
    const q = (url.searchParams.get('q') || url.searchParams.get('search') || '').trim().toLowerCase();
    const limit = parseInt(url.searchParams.get('limit') || '0', 10);
    const offset = parseInt(url.searchParams.get('offset') || '0', 10);

    // Universes page: every studio count in one request instead of one each
    if (url.searchParams.get('studios') === '1') {
      return json({ studios: await studioSummary() }, 200, {}, 'long');
    }

    const year = url.searchParams.get('year');
    const sort = url.searchParams.get('sort');
    const now = Date.now();
    // Fast path for the homepage's first paint and hero slider: ask Firebase for
    // only the newest N records instead of downloading + parsing the full
    // catalog. Filtered/searched/paginated requests still use the full cache.
    const simple = !type && !genre && !region && !q && !year && !sort && offset === 0 && limit > 0 && limit <= 200;
    let usedFastPath = false;
    let fastTotal = 0;
    let list = [];

    if (simple) {
      // Only works when the RTDB rules define .indexOn for addedAt; otherwise
      // getRecentMovies returns null once and we use the full cached catalog.
      const recent = await getRecentMovies(limit).catch(() => null);
      if (recent) {
        usedFastPath = true;
        const count = await getCatalogCount().catch(() => 0);
        list = Object.entries(recent)
          .map(([id, val]) => ({ id, ...(val || {}) }))
          .filter((m) => !m.scheduledAt || m.scheduledAt <= now)
          .sort((a, b) => (b.heroAt || b.addedAt || 0) - (a.heroAt || a.addedAt || 0));
        fastTotal = count || list.length;
      }
    }

    if (!usedFastPath) {
      const allData = await getAllMovies();
      if (!allData || typeof allData !== 'object') {
        return json({ movies: [], total: 0 }, 200, {}, 'list');
      }

      list = prepareCatalog(allData);
    }

    if (year) list = list.filter((m) => String(m.year) === year);
    if (sort === 'rating') list = [...list].sort((a, b) => (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0));
    if (sort === 'title') list = [...list].sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));

    let total;

    list.forEach(normalizeSeasons);

    // Canonical type check — tolerant of legacy/variant values written over time
    // ('tv', 'series', 'tv-series', 'tvshows', ...) vs movies ('movie', 'film', missing).
    const normType = (v) => String(v == null ? '' : v).trim().toLowerCase();
    const isTVType = (t) =>
      t === 'tv' || t === 'series' || t === 'tv-series' || t === 'tvseries' ||
      t === 'tvshows' || t === 'tv_shows' || t === 'tv-shows' ||
      t === 'tv show' || t === 'tvshow' || t === 'show' || t === 'tv shows';

    if (type) {
      const t = normType(type);
      if (t === 'movie' || t === 'movies' || t === 'film' || t === 'films') {
        list = list.filter((m) => !isTVType(normType(m.type)));
      } else if (t === 'tv' || t === 'series' || t === 'tv-series' || t === 'tvshows' || t === 'show') {
        list = list.filter((m) => isTVType(normType(m.type)));
      }
    }

    if (q) {
      list = list.filter((m) => String(m.title || '').toLowerCase().includes(q));
    }

    // region=asia → Korean & Asian titles (matched on the admin Country / Language fields)
    if (region === 'asia' || region === 'asian') {
      const ASIAN = new Set(['south korea','korea','republic of korea','korean','japan','japanese','china','chinese','mandarin','cantonese','hong kong','taiwan','thailand','thai','vietnam','vietnamese','philippines','filipino','tagalog','indonesia','indonesian','malaysia','malay','singapore']);
      const parts = (v) => String(v || '').toLowerCase().split(/[,/|&]/).map((x) => x.trim()).filter(Boolean);
      list = list.filter((m) => parts(m.country).concat(parts(m.language)).some((x) => ASIAN.has(x)));
    }

    if (genre) {
      const g = genre.toLowerCase().trim();
      // studio pages also match by TMDB ID, no manual tag needed
      const matches = genreMatcher(g, await getStudioKeys(g));
      list = list.filter(matches);
    }

    // region=india → Indian titles only (admin Country / Language fields)
    if (region === 'india' || region === 'indian') {
      const INDIAN = new Set(['india','indian','hindi','tamil','telugu','malayalam','kannada','punjabi','marathi','gujarati','bengali']);
      const parts = (v) => String(v || '').toLowerCase().split(/[,/|&]/).map((x) => x.trim()).filter(Boolean);
      list = list.filter((m) => parts(m.country).concat(parts(m.language)).some((x) => INDIAN.has(x)));
    }

    if (usedFastPath) {
      total = fastTotal;
    } else {
      total = list.length;
      if (limit > 0) list = list.slice(offset, offset + limit);
    }

    // Optimize response: only include fields needed by index.html, including descriptions for hero slides.
    // Include seriesStatus + lightweight seasons summary so TV status badges ("S{n} Complete" / "S{n} XEP") can render on homepage.
    const optimizedList = list.map(m => {
      const isTV = m.type === 'tv' || m.type === 'series' || m.type === 'tv-series';
      const seasonsSummary = isTV && Array.isArray(m.seasons)
        ? m.seasons.map(s => ({
            season: s.season,
            episodeCount: Array.isArray(s.episodes) ? s.episodes.length : (s.episodeCount || 0)
          }))
        : undefined;

      return {
        id: m.id,
        type: m.type,
        genre: m.genre,
        poster: m.poster,
        title: m.title,
        description: m.description || m.desc || '',
        quality: m.quality,
        rating: m.rating,
        year: m.year,
        seriesStatus: isTV ? (m.seriesStatus || 'ongoing') : undefined,
        seasons: seasonsSummary,
        language: m.language || '',
        country: m.country || '',
        views: typeof m.views === 'number' ? m.views : 0,
        addedAt: m.addedAt || 0,
        heroAt: m.heroAt || 0,
        backdrop: m.backdrop || '',
        lastEp: isTV ? lastEpOf(m) : undefined,
      };
    });

    const isStudio = genre && STUDIO_SLUGS.includes(genre.toLowerCase().trim());
    return json({ movies: optimizedList, total }, 200, {}, isStudio ? 'long' : 'list');
  } catch (err) {
    console.error('Edge Function /api/movies failed:', err);
    return error(err.message || 'Internal Server Error', 500);
  }
}
