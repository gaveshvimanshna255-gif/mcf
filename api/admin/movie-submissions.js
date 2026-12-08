// ============================================================================
// Movie Mania LK — Movie / TV submission & approval queue
// Endpoint: /api/admin/movie-submissions
//
// Owners publish directly (catalog.publish).
// Admins with catalog.write submit into `movieDrafts/` — nothing reaches the
// public `movies/` tree until an Owner or another Admin approves it.
// Admins with catalog.approve can review other people's submissions, never
// their own (four-eyes rule).
//
// Draft shape:
//   movieDrafts/{draftId} = {
//     draftId, status, targetId, movie, scheduledAt,
//     submittedBy, submittedByEmail, submittedByName, submittedAt,
//     reviewedBy, reviewedByEmail, reviewedByName, reviewedAt, reviewNote,
//     publishedId
//   }
// ============================================================================

import { json, error, handleOptions } from '../_lib/respond.js';
import { guard } from '../_lib/adminSession.js';
import { contentDb } from '../_lib/rtdb.js';
import { writeAudit } from '../_lib/audit.js';
import { randomHex } from '../_lib/passwords.js';

export const config = { runtime: 'edge' };
const NO_STORE = { 'Cache-Control': 'no-store' };
const ok = (data, status = 200) => json(data, status, NO_STORE);
const fail = (message, status = 400) => error(message, status, NO_STORE);

const MAX_MOVIE_BYTES = 400_000;
const MAX_DRAFTS = 500;

function authorize(request, permission) {
  return guard(request, permission, (message, status) => error(message, status, NO_STORE));
}

function cleanText(value, max = 200) {
  return String(value ?? '').trim().slice(0, max);
}

function slugifyTitle(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[''`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'untitled';
}

function cloneMovie(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Movie data is required.' };
  }
  let serialized;
  try {
    serialized = JSON.stringify(input);
  } catch (_) {
    return { ok: false, error: 'Movie data is not valid JSON.' };
  }
  if (serialized.length > MAX_MOVIE_BYTES) {
    return { ok: false, error: 'Movie data is too large.' };
  }
  const movie = JSON.parse(serialized);
  if (typeof movie.title !== 'string' || !movie.title.trim()) {
    return { ok: false, error: 'Title is required.' };
  }
  movie.title = cleanText(movie.title, 200);
  movie.type = movie.type === 'tv' ? 'tv' : 'movie';
  // Never let a submission spoof publication metadata.
  delete movie.publishStatus;
  delete movie.approvedBy;
  delete movie.approvedByName;
  delete movie.approvedAt;
  delete movie.publishedAt;
  delete movie.submittedBy;
  return { ok: true, movie };
}

function publicDraft(draft) {
  return {
    draftId: draft.draftId,
    status: draft.status || 'pending',
    targetId: draft.targetId || null,
    movie: draft.movie || {},
    scheduledAt: draft.scheduledAt || null,
    submittedBy: draft.submittedBy || null,
    submittedByEmail: draft.submittedByEmail || '',
    submittedByName: draft.submittedByName || draft.submittedByEmail || 'Admin',
    submittedAt: draft.submittedAt || null,
    reviewedBy: draft.reviewedBy || null,
    reviewedByName: draft.reviewedByName || '',
    reviewedAt: draft.reviewedAt || null,
    reviewNote: draft.reviewNote || '',
    publishedId: draft.publishedId || null,
  };
}

async function uniqueMovieId(title, existing) {
  const base = slugifyTitle(title);
  for (let i = 0; i < 20; i++) {
    const candidate = `${base}-${Math.floor(Math.random() * 90) + 10}`;
    if (!existing[candidate]) return candidate;
  }
  return `${base}-${Date.now().toString().slice(-6)}`;
}

function applyReviewer(target, movie, ctx) {
  const now = Date.now();
  const base = target && typeof target === 'object' ? target : {};
  const merged = {
    ...base,
    ...movie,
    // Stats and original timestamps must survive an approved edit.
    views: Number(base.views || 0),
    downloads_count: Number(base.downloads_count || 0),
    online_watch: Number(base.online_watch || 0),
    addedAt: base.addedAt || now,
    heroAt: now,
    publishStatus: 'published',
    publishedAt: now,
    approvedBy: ctx.uid,
    approvedByName: ctx.name || ctx.email || 'Owner',
    approvedByEmail: ctx.email || '',
  };
  if (!merged.addedByName) {
    merged.addedByName = merged.approvedByName;
  }
  return merged;
}

function sanitizePatch(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Patch data is required.' };
  }
  let serialized;
  try {
    serialized = JSON.stringify(input);
  } catch (_) {
    return { ok: false, error: 'Patch data is not valid JSON.' };
  }
  if (serialized.length > 100_000) {
    return { ok: false, error: 'Patch data is too large.' };
  }
  const patch = JSON.parse(serialized);
  for (const key of Object.keys(patch)) {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) delete patch[key];
  }
  return { ok: true, patch };
}

async function publishMovie(movie, targetId, ctx) {
  const all = (await contentDb.get('movies')) || {};
  const id = targetId || (await uniqueMovieId(movie.title, all));
  const target = targetId ? all[targetId] : null;
  if (targetId && !target) {
    return { ok: false, status: 404, error: 'The movie being edited no longer exists.' };
  }
  const record = applyReviewer(target, movie, ctx);
  await contentDb.set(`movies/${id}`, record);
  return { ok: true, id, movie: record };
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') return handleOptions();

  try {
    const url = new URL(request.url);
    const method = request.method;
    const body =
      method === 'GET' || method === 'DELETE'
        ? {}
        : await request.json().catch(() => ({}));
    const action = cleanText(body.action || url.searchParams.get('action') || '', 40);

    // --------------------------------------------------------------- LIST
    if (method === 'GET' || action === 'list') {
      const auth = await authorize(request, 'catalog.read');
      if (!auth.allowed) return auth.response;

      const canSubmit = auth.ctx.permissions.includes('catalog.write');
      const canApprove = auth.ctx.permissions.includes('catalog.approve');
      if (!canSubmit && !canApprove && auth.ctx.role !== 'owner') {
        return fail('Forbidden: missing permission to view submissions.', 403);
      }

      const raw = (await contentDb.get('movieDrafts')) || {};
      let drafts = Object.values(raw).filter((d) => d && typeof d === 'object');
      if (auth.ctx.role !== 'owner' && !canApprove) {
        drafts = drafts.filter((d) => d.submittedBy === auth.ctx.uid);
      }
      drafts.sort((a, b) => Number(b.submittedAt || 0) - Number(a.submittedAt || 0));

      return ok({
        submissions: drafts.slice(0, MAX_DRAFTS).map(publicDraft),
        canSubmit,
        canApprove,
        isOwner: auth.ctx.role === 'owner',
        uid: auth.ctx.uid,
      });
    }

    // ------------------------------------------------------------- SUBMIT
    if (method === 'POST' && (!action || action === 'submit')) {
      const auth = await authorize(request, 'catalog.write');
      if (!auth.allowed) return auth.response;

      const parsed = cloneMovie(body.movie);
      if (!parsed.ok) return fail(parsed.error, 400);

      const targetId = cleanText(body.targetId, 120) || null;
      if (targetId) {
        const existing = await contentDb.get(`movies/${targetId}`);
        if (!existing) return fail('The movie being edited no longer exists.', 404);
      }

      const now = Date.now();
      const draftId = `draft_${now}_${randomHex(6)}`;
      const draft = {
        draftId,
        status: 'pending',
        targetId,
        movie: parsed.movie,
        scheduledAt: Number(parsed.movie.scheduledAt) || null,
        submittedBy: auth.ctx.uid,
        submittedByEmail: auth.ctx.email || '',
        submittedByName: auth.ctx.name || auth.ctx.email || 'Admin',
        submittedAt: now,
        reviewedBy: null,
        reviewedByName: '',
        reviewedAt: null,
        reviewNote: '',
        publishedId: null,
      };
      await contentDb.set(`movieDrafts/${draftId}`, draft);

      await writeAudit(auth.ctx, 'catalog.submit', {
        resourceType: 'movieDraft',
        resourceId: draftId,
        metadata: { title: parsed.movie.title, targetId, type: parsed.movie.type },
        request,
      });

      return ok({
        success: true,
        message: targetId
          ? 'Edit submitted for approval. The live title is unchanged until it is approved.'
          : 'Submitted for approval. It will go live after an Owner or another Admin approves it.',
        submission: publicDraft(draft),
      });
    }

    // ------------------------------------------------------------- PUBLISH
    if (method === 'POST' && action === 'publish') {
      const auth = await authorize(request, 'catalog.publish');
      if (!auth.allowed) return auth.response;

      const parsed = cloneMovie(body.movie);
      if (!parsed.ok) return fail(parsed.error, 400);

      const targetId = cleanText(body.targetId, 120) || null;
      const published = await publishMovie(parsed.movie, targetId, auth.ctx);
      if (!published.ok) return fail(published.error, published.status);

      await writeAudit(auth.ctx, targetId ? 'catalog.update' : 'catalog.create', {
        resourceType: 'movie',
        resourceId: published.id,
        metadata: { title: parsed.movie.title, direct: true },
        request,
      });

      return ok({
        success: true,
        published: true,
        movieId: published.id,
        message: targetId ? 'Movie updated and published.' : 'Movie published.',
      });
    }

    // ------------------------------------------------------------- APPROVE
    if (method === 'POST' && action === 'approve') {
      const auth = await authorize(request, 'catalog.approve');
      if (!auth.allowed) return auth.response;

      const draftId = cleanText(body.draftId || body.id, 140);
      if (!draftId) return fail('Missing submission id.', 400);

      const draft = await contentDb.get(`movieDrafts/${draftId}`);
      if (!draft) return fail('Submission not found.', 404);
      if (draft.status !== 'pending') {
        return fail(`This submission is already ${draft.status || 'reviewed'}.`, 409);
      }
      if (draft.submittedBy === auth.ctx.uid) {
        return fail('You cannot approve your own submission. Ask an Owner or another Admin.', 403);
      }

      const parsed = cloneMovie(draft.movie);
      if (!parsed.ok) return fail(parsed.error, 400);

      const published = await publishMovie(parsed.movie, draft.targetId, auth.ctx);
      if (!published.ok) return fail(published.error, published.status);

      const now = Date.now();
      await contentDb.update(`movieDrafts/${draftId}`, {
        status: 'approved',
        reviewedBy: auth.ctx.uid,
        reviewedByEmail: auth.ctx.email || '',
        reviewedByName: auth.ctx.name || auth.ctx.email || 'Admin',
        reviewedAt: now,
        reviewNote: cleanText(body.note, 400),
        publishedId: published.id,
      });

      await writeAudit(auth.ctx, 'catalog.approve', {
        resourceType: 'movieDraft',
        resourceId: draftId,
        metadata: {
          title: parsed.movie.title,
          publishedId: published.id,
          submittedBy: draft.submittedByEmail,
        },
        request,
      });

      return ok({
        success: true,
        movieId: published.id,
        message: 'Approved and published.',
      });
    }

    // -------------------------------------------------------------- REJECT
    if (method === 'POST' && action === 'reject') {
      const auth = await authorize(request, 'catalog.approve');
      if (!auth.allowed) return auth.response;

      const draftId = cleanText(body.draftId || body.id, 140);
      if (!draftId) return fail('Missing submission id.', 400);

      const draft = await contentDb.get(`movieDrafts/${draftId}`);
      if (!draft) return fail('Submission not found.', 404);
      if (draft.status !== 'pending') {
        return fail(`This submission is already ${draft.status || 'reviewed'}.`, 409);
      }
      if (draft.submittedBy === auth.ctx.uid) {
        return fail('You cannot review your own submission.', 403);
      }

      const note = cleanText(body.note || body.reason, 400);
      await contentDb.update(`movieDrafts/${draftId}`, {
        status: 'rejected',
        reviewedBy: auth.ctx.uid,
        reviewedByEmail: auth.ctx.email || '',
        reviewedByName: auth.ctx.name || auth.ctx.email || 'Admin',
        reviewedAt: Date.now(),
        reviewNote: note,
      });

      await writeAudit(auth.ctx, 'catalog.reject', {
        resourceType: 'movieDraft',
        resourceId: draftId,
        metadata: { title: draft.movie?.title || '', note, submittedBy: draft.submittedByEmail },
        request,
      });

      return ok({ success: true, message: 'Submission rejected.' });
    }

    // ------------------------------------------------------------ WITHDRAW
    if (method === 'POST' && (action === 'withdraw' || action === 'delete')) {
      const auth = await authorize(request, 'catalog.write');
      if (!auth.allowed) return auth.response;

      const draftId = cleanText(body.draftId || body.id, 140);
      if (!draftId) return fail('Missing submission id.', 400);

      const draft = await contentDb.get(`movieDrafts/${draftId}`);
      if (!draft) return fail('Submission not found.', 404);
      if (auth.ctx.role !== 'owner' && draft.submittedBy !== auth.ctx.uid) {
        return fail('You can only withdraw your own submission.', 403);
      }
      if (draft.status !== 'pending') {
        return fail('Only pending submissions can be withdrawn.', 409);
      }

      await contentDb.remove(`movieDrafts/${draftId}`);
      await writeAudit(auth.ctx, 'catalog.withdraw', {
        resourceType: 'movieDraft',
        resourceId: draftId,
        metadata: { title: draft.movie?.title || '' },
        request,
      });
      return ok({ success: true, message: 'Submission withdrawn.' });
    }

    // -------------------------------------------------------------- PATCH
    if (method === 'POST' && action === 'patch-movie') {
      const auth = await authorize(request, 'catalog.publish');
      if (!auth.allowed) return auth.response;

      const id = cleanText(body.id, 140);
      if (!id) return fail('Missing movie id.', 400);
      const parsedPatch = sanitizePatch(body.patch);
      if (!parsedPatch.ok) return fail(parsedPatch.error, 400);
      const patch = parsedPatch.patch;
      await contentDb.update(`movies/${id}`, patch);
      await writeAudit(auth.ctx, 'catalog.patch', {
        resourceType: 'movie',
        resourceId: id,
        metadata: { keys: Object.keys(patch) },
        request,
      });
      return ok({ success: true, message: 'Movie updated.', id });
    }

    // ------------------------------------------------------------- DELETE
    if (method === 'POST' && action === 'delete-movie') {
      const auth = await authorize(request, 'catalog.delete');
      if (!auth.allowed) return auth.response;

      const id = cleanText(body.id, 140);
      if (!id) return fail('Missing movie id.', 400);
      await contentDb.remove(`movies/${id}`);
      await writeAudit(auth.ctx, 'catalog.delete', {
        resourceType: 'movie',
        resourceId: id,
        metadata: { title: cleanText(body.title, 200) },
        request,
      });
      return ok({ success: true, message: 'Movie deleted.', id });
    }

    // ---------------------------------------------------------- BULK PATCH
    if (method === 'POST' && action === 'patch-movies') {
      const auth = await authorize(request, 'catalog.publish');
      if (!auth.allowed) return auth.response;

      const ids = Array.isArray(body.ids) ? body.ids.slice(0, 1000).map((id) => cleanText(id, 140)) : [];
      if (!ids.length) return fail('No movie ids supplied.', 400);
      const parsedPatch = sanitizePatch(body.patch);
      if (!parsedPatch.ok) return fail(parsedPatch.error, 400);

      await Promise.all(
        ids.map((id) => contentDb.update(`movies/${id}`, parsedPatch.patch))
      );
      await writeAudit(auth.ctx, 'catalog.patch.bulk', {
        resourceType: 'movie',
        metadata: { count: ids.length, keys: Object.keys(parsedPatch.patch) },
        request,
      });
      return ok({ success: true, message: `${ids.length} movies updated.` });
    }

    // ------------------------------------------------------- CLEAR CATALOG
    if (method === 'POST' && action === 'clear-all-movies') {
      const auth = await authorize(request, 'catalog.publish');
      if (!auth.allowed) return auth.response;

      const all = (await contentDb.get('movies')) || {};
      const ids = Object.keys(all);
      await Promise.all(ids.map((id) => contentDb.remove(`movies/${id}`)));
      await writeAudit(auth.ctx, 'catalog.clear', {
        resourceType: 'movie',
        metadata: { count: ids.length },
        request,
      });
      return ok({ success: true, message: `${ids.length} movies removed.` });
    }

    return fail('Method not allowed', 405);
  } catch (err) {
    console.error('[movie-submissions]', err);
    return fail(err?.message || 'Submission operation failed', 500);
  }
}
