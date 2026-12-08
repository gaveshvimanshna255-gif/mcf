// ============================================================================
// Movie Mania LK — Audit log API (Owner only)
// Endpoint: /api/admin/audit
// Read + CSV export only. There is deliberately no update/delete endpoint.
// ============================================================================

import { json, error, handleOptions } from '../_lib/respond.js';
import { guard } from '../_lib/adminSession.js';
import { rtdb } from '../_lib/rtdb.js';
import { writeAudit } from '../_lib/audit.js';

export const config = {
  runtime: 'edge',
};

const NO_STORE = { 'Cache-Control': 'no-store' };
const ok = (data, status = 200) => json(data, status, NO_STORE);

function csvCell(value) {
  const s = value == null ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') return handleOptions();
  if (request.method !== 'GET') {
    return error('Method not allowed', 405, NO_STORE);
  }

  const auth = await guard(request, 'audit.read', (message, status) =>
    error(message, status, NO_STORE)
  );
  if (!auth.allowed) return auth.response;

  try {
    const url = new URL(request.url);
    const raw = (await rtdb.get('audit')) || {};
    let entries = Object.values(raw).filter((e) => e && typeof e === 'object');

    const action = url.searchParams.get('action');
    const actor = url.searchParams.get('actor');
    const resource = url.searchParams.get('resource');
    const status = url.searchParams.get('status');
    const from = Number(url.searchParams.get('from') || 0);
    const to = Number(url.searchParams.get('to') || 0);
    const limit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit') || 100)));

    if (action && action !== 'list') entries = entries.filter((e) => String(e.action || '').includes(action));
    if (actor) entries = entries.filter((e) => String(e.actorUid || e.actorEmail || '').includes(actor));
    if (resource) entries = entries.filter((e) => String(e.resourceType || '').includes(resource));
    if (status) entries = entries.filter((e) => String(e.status || '') === status);
    if (from) entries = entries.filter((e) => Number(e.createdAt || 0) >= from);
    if (to) entries = entries.filter((e) => Number(e.createdAt || 0) <= to);

    entries.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));

    if (url.searchParams.get('format') === 'csv') {
      const header = [
        'createdAt', 'action', 'actorEmail', 'actorRole', 'status',
        'resourceType', 'resourceId', 'ip', 'requestId', 'metadata',
      ];
      const lines = [header.join(',')];
      for (const e of entries.slice(0, limit)) {
        lines.push(
          [
            e.createdAt ? new Date(e.createdAt).toISOString() : '',
            e.action,
            e.actorEmail,
            e.actorRole,
            e.status,
            e.resourceType,
            e.resourceId,
            e.ip,
            e.requestId,
            JSON.stringify(e.metadata || {}),
          ]
            .map(csvCell)
            .join(',')
        );
      }
      await writeAudit(auth.ctx, 'audit.export', {
        resourceType: 'audit',
        metadata: { format: 'csv', count: entries.slice(0, limit).length },
        request,
      });
      return new Response(lines.join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="audit-${new Date().toISOString().slice(0, 10)}.csv"`,
          ...NO_STORE,
        },
      });
    }

    return ok({
      entries: entries.slice(0, limit).map((e) => ({
        id: e.id,
        createdAt: e.createdAt,
        timestamp: e.createdAt,
        action: e.action,
        actor: e.actorEmail || e.actorUid || 'system',
        actorEmail: e.actorEmail,
        actorRole: e.actorRole,
        status: e.status,
        resourceType: e.resourceType,
        resourceId: e.resourceId,
        detail: e.metadata ? JSON.stringify(e.metadata) : (e.detail || ''),
        metadata: e.metadata || {},
        ip: e.ip,
      })),
      total: entries.length,
    });
  } catch (err) {
    return error(err.message || 'Audit lookup failed', 500, NO_STORE);
  }
}
