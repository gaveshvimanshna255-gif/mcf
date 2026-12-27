// Auto studio matching: asks TMDB which titles each studio made, so catalog
// posts with a TMDB ID show up on /universe/<studio> without a manual genre tag.
const TMDB_API = 'https://api.themoviedb.org/3';
const MAX_PAGES = 5; // 20 titles a page, most popular first
const GOOD_TTL = 24 * 60 * 60 * 1000;
const RETRY_TTL = 5 * 60 * 1000;

// TMDB company ids (several ids are joined with "|" = any of them)
const STUDIOS = {
  marvel: '420', dc: '429|9993|128064|184898', 'warner-bros': '174', columbia: '5',
  universal: '33', paramount: '4', disney: '2', pixar: '3', a24: '41077', sony: '34', hbo: '3268',
};
const TV_QUERY = { hbo: 'with_networks=49' };
const cache = new Map();

async function discover(kind, query, token) {
  let ok = true;
  const page = async (n) => {
    try {
      const res = await fetch(`${TMDB_API}/discover/${kind}?${query}&sort_by=popularity.desc&page=${n}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`TMDB ${res.status}`);
      return await res.json();
    } catch (_) {
      ok = false;
      return { results: [] };
    }
  };
  const first = await page(1);
  const last = Math.min(first.total_pages || 1, MAX_PAGES);
  const rest = await Promise.all(Array.from({ length: last - 1 }, (_, i) => page(i + 2)));
  const keys = [first, ...rest].flatMap((p) => (p.results || []).map((r) => `${kind}:${r.id}`));
  return { keys, ok };
}

export const STUDIO_SLUGS = Object.keys(STUDIOS);

/** Set of "movie:<id>" / "tv:<id>" for a studio slug. Empty for unknown studios. */
export async function getStudioKeys(slug) {
  const ids = Object.hasOwn(STUDIOS, slug) ? STUDIOS[slug] : null;
  const token = String(process.env.TMDB_TOKEN || '').trim();
  if (!ids || !token) return new Set();
  const hit = cache.get(slug);
  if (hit && hit.expires > Date.now()) return hit.keys;
  const company = `with_companies=${encodeURIComponent(ids)}`;
  const [movie, tv] = await Promise.all([
    discover('movie', company, token),
    discover('tv', TV_QUERY[slug] || company, token),
  ]);
  const keys = new Set([...movie.keys, ...tv.keys]);
  cache.set(slug, { keys, expires: Date.now() + (movie.ok && tv.ok ? GOOD_TTL : RETRY_TTL) });
  return keys;
}
