// ============================================================================
// Movie Mania LK — Subtitle submissions & review queue
// Endpoint: /api/admin/subtitles
//
// Subbers submit work into `subtitles/{id}`. Owners/Admins approve or reject.
// Trusted Subbers may auto-publish. Every mutation is audited.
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

function cleanText(value, max = 160) {
  return String(value || '').trim().slice(0, max);
}

async function authorize(request, permission) {
  return guard(request, permission, (message, status) => error(message, status, NO_STORE));
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') return handleOptions();

  try {
    const method = request.method;
    const url = new URL(request.url);
    const body = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));
    const action = body.action || url.searchParams.get('action') || '';

    // -------------------------------------------------------------- LIST
    if (method === 'GET' || action === 'list') {
      const auth = await authorize(request, 'subtitle.read');
      if (!auth.allowed) return auth.response;

      const raw = (await contentDb.get('subtitles')) || {};
      let items = Object.entries(raw).map(([id, value]) => ({
        id,
        ...value,
        subUrl: value.fileUrl || value.subUrl,
        fileUrl: value.fileUrl || value.subUrl,
      }));
      if (auth.ctx.role === 'subber') {
        items = items.filter((item) => item.submittedBy === auth.ctx.uid);
      }
      items.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      return ok({ submissions: items, canReview: auth.ctx.role !== 'subber' });
    }

    // ------------------------------------------------------------ SUBMIT
    if (method === 'POST' && (!action || action === 'submit')) {
      const auth = await authorize(request, 'subtitle.write');
      if (!auth.allowed) return auth.response;

      const movieId = cleanText(body.movieId, 120);
      const fileUrl = cleanText(body.fileUrl || body.subUrl, 600);
      if (!movieId || !fileUrl) return fail('A title and subtitle file URL are required.', 400);

      const autoPublish = (auth.ctx.trusted && auth.ctx.role === 'subber') || auth.ctx.role === 'owner' || auth.ctx.role === 'admin';
      const id = `sub_${Date.now()}_${randomHex(6)}`;
      const record = {
        movieId,
        movieTitle: cleanText(body.movieTitle, 200) || movieId,
        language: cleanText(body.language, 60) || 'Sinhala',
        source: cleanText(body.source, 200),
        author: cleanText(body.author, 120) || auth.ctx.email,
        fileUrl,
        subUrl: fileUrl,
        status: autoPublish ? 'approved' : 'pending',
        submittedBy: auth.ctx.uid,
        submittedByEmail: auth.ctx.email,
        reviewedBy: autoPublish ? 'auto' : null,
        reviewNote: '',
        createdAt: Date.now(),
        reviewedAt: autoPublish ? Date.now() : null,
      };
      await contentDb.set(`subtitles/${id}`, record);

      if (autoPublish) {
        await contentDb.update(`movies/${movieId}`, {
          subtitleUrl: fileUrl,
          subUrl: fileUrl,
          subBy: record.author || record.source || auth.ctx.email || 'MovieMania LK',
        }).catch(() => {});
      }

      await writeAudit(auth.ctx, 'subtitle.submit', {
        resourceType: 'subtitle',
        resourceId: id,
        metadata: { movieId, status: record.status },
        request,
      });
      return ok({ success: true, submission: { id, ...record } });
    }

    // ------------------------------------------------------------ REVIEW (APPROVE / REJECT)
    if (method === 'POST' && ['approve', 'reject'].includes(action)) {
      const auth = await authorize(request, 'subtitle.approve');
      if (!auth.allowed) return auth.response;

      const id = cleanText(body.id || body.submissionId, 120);
      if (!id) return fail('Missing submission id.', 400);
      const existing = await contentDb.get(`subtitles/${id}`);
      if (!existing) return fail('Submission not found.', 404);

      const patch = {
        status: action === 'approve' ? 'approved' : 'rejected',
        reviewedBy: auth.ctx.uid,
        reviewNote: cleanText(body.reason, 400),
        reviewedAt: Date.now(),
      };
      await contentDb.update(`subtitles/${id}`, patch);

      const subFileUrl = existing.fileUrl || existing.subUrl;
      if (action === 'approve' && existing.movieId && subFileUrl) {
        await contentDb.update(`movies/${existing.movieId}`, {
          subtitleUrl: subFileUrl,
          subUrl: subFileUrl,
          subBy: existing.author || existing.source || 'MovieMania LK'
        }).catch(() => {});
      }

      await writeAudit(auth.ctx, `subtitle.${action}`, {
        resourceType: 'subtitle',
        resourceId: id,
        metadata: { movieId: existing.movieId, reason: patch.reviewNote },
        request,
      });
      return ok({ success: true, submission: { id, ...existing, ...patch } });
    }

    return fail('Method not allowed', 405);
  } catch (err) {
    return fail(err.message || 'Subtitle operation failed', 500);
  }
}
