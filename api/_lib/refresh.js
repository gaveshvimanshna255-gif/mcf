// Instant updates: every admin change bumps a version number and deletes the
// cached pages, so long cache times never show old movies.
import { dangerouslyDeleteByTag } from '@vercel/functions';

export const CACHE_TAG = 'catalog';
let pending = null;

async function run(contentDb) {
  // 1) tells running functions to drop their in-memory movie list
  await contentDb.set('settings/catalogVersion', Date.now());
  // 2) deletes the CDN copies
  await dangerouslyDeleteByTag(CACHE_TAG);
}

/** Call after a successful write. Writes made together share one purge. */
export function catalogChanged(contentDb) {
  if (!pending) {
    pending = new Promise((resolve) => setTimeout(resolve, 50))
      .then(() => {
        pending = null;
        return run(contentDb);
      })
      // a failed purge must never fail the admin's save; caches still expire by time
      .catch((err) => console.error('catalog refresh failed:', err));
  }
  return pending;
}
