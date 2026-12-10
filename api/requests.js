// ============================================================================
// Movie Mania LK — Edge Function: User Title Requests API
// Endpoint: /api/requests
// ============================================================================

import { json, error, handleOptions } from './_lib/respond.js';
import { getRequests, postRequest } from './_lib/firebase.js';

export const config = {
  runtime: 'edge',
};

export default async function handler(request) {
  const customHeader = request.headers.get('X-Frontend-Access');
  if (customHeader !== 'true') {
    return error('Access denied: Direct access not allowed', 403);
  }

  if (request.method === 'OPTIONS') {
    return handleOptions();
  }

  if (request.method === 'GET') {
    try {
      const requests = (await getRequests(60))
        .filter((r) => r.mediaType !== 'feature')
        .slice(0, 30);
      return json(requests, 200, {}, 'none');
    } catch (err) {
      return error(err.message, 500);
    }
  }

  if (request.method === 'POST') {
    try {
      const body = await request.json();
      const movie = (body.movie || body.title || '').trim().slice(0, 150);
      const user = (body.user || body.name || '').trim().slice(0, 80);
      const email = (body.email || '').trim().slice(0, 100);

      if (!movie || !user || !email) {
        return error('Missing required fields: movie, user, email', 400);
      }

      const isFeature = body.type === 'feature';
      const note = isFeature ? String(body.note || movie).trim().slice(0, 500) : '';

      const payload = {
        movie,
        tmdbId: isFeature ? null : (body.tmdbId || null),
        mediaType: isFeature ? 'feature' : (body.mediaType || 'movie'),
        posterPath: isFeature ? '' : (body.posterPath || ''),
        ...(isFeature ? { note } : {}),
        user,
        email,
        time: Date.now(),
        status: 'pending',
      };

      const result = await postRequest(payload);
      return json({ success: true, id: result.name }, 201);
    } catch (err) {
      return error(err.message || 'Failed to submit request', 500);
    }
  }

  return error('Method not allowed', 405);
}
