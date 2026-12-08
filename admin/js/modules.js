// ============================================================================
// Phase 3 module loaders: Content, Moderation, People, Audit, Subtitles
// Each registers window.AdminViews[view].load for core.js routing.
// ============================================================================

import { api, esc, toast, formatNumber, formatDate, state, skeletonLines, emptyState, confirmDialog } from './core.js';

async function db(path) {
  const { ok, data } = await api('/api/admin/db?path=' + encodeURIComponent(path));
  return ok ? data : null;
}

function statusBadge(status) {
  const map = {
    active: 'success', approved: 'success', done: 'success', fixed: 'success',
    pending: 'warn', suspended: 'warn', rejected: 'danger', disabled: 'danger',
  };
  return `<span class="badge ${map[status] || ''}">${esc(status || '—')}</span>`;
}

function table(headers, rows) {
  if (!rows.length) return emptyState('Nothing here yet', 'New items will appear automatically.', '◇');
  return `<div class="table-wrap"><table class="data"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('')}</tbody></table></div>`;
}

// ------------------------------------------------------------------ CONTENT
let movieCache = [];
async function loadContent() {
  const host = document.getElementById('placeholder-content');
  if (!host) return;
  host.innerHTML = skeletonLines(6);
  const data = await db('movies');
  movieCache = data && typeof data === 'object' ? Object.entries(data).map(([id, m]) => ({ id, ...m })) : [];
  renderContent('');
}

function renderContent(query) {
  const host = document.getElementById('placeholder-content');
  if (!host) return;
  const q = String(query || '').toLowerCase();
  const rows = movieCache
    .filter((m) => !q || String(m.title || '').toLowerCase().includes(q))
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, 100);
  host.innerHTML = `<div class="filterbar">
      <input id="contentSearch" placeholder="Search titles…" aria-label="Search titles" value="${esc(query || '')}">
      <button class="btn secondary" onclick="modActions.renderContent(document.getElementById('contentSearch').value)">Search</button>
      <a class="btn" href="/admin/index.html" data-permission="catalog.write">Open editor</a>
    </div>` + table(['Title', 'Type', 'Views', 'Downloads', 'Actions'], rows.map((m) => `<tr>
      <td><b>${esc(m.title || '(No title)')}</b><div style="color:var(--text-3);font-size:10px">${esc(m.year || '')}</div></td>
      <td>${esc(m.type || 'movie')}</td>
      <td class="num">${formatNumber(m.views)}</td>
      <td class="num">${formatNumber(m.downloads_count)}</td>
      <td>${state.me?.role === 'subber' ? 'Read only' : `<button class="btn danger sm" onclick="modActions.deleteMovie('${encodeURIComponent(m.id)}')">Delete</button>`}</td>
    </tr>`));
}

async function deleteMovie(id) {
  const mid = decodeURIComponent(id);
  const movie = movieCache.find((m) => m.id === mid);
  if (!(await confirmDialog(`Delete "${movie?.title || 'this title'}"? This cannot be undone.`, 'Delete title'))) return;
  const { ok, data } = await api('/api/admin/db?path=' + encodeURIComponent('movies/' + mid), { method: 'DELETE' });
  if (!ok) return toast(data.error || 'Delete failed.', 'error');
  toast('Title deleted.');
  loadContent();
}

// --------------------------------------------------------------- MODERATION
async function loadModeration() {
  const host = document.getElementById('placeholder-moderation');
  if (!host) return;
  host.innerHTML = skeletonLines(6);
  const [requests, reports, comments] = await Promise.all([
    db('requests'), db('reports/broken_links'), db('comments'),
  ]);

  const reqRows = Object.entries(requests || {}).map(([key, r]) => `<tr>
    <td><b>${esc(r.movie || '')}</b></td><td>${esc(r.user || '')}</td>
    <td>${statusBadge(r.status || 'pending')}</td>
    <td>${r.status === 'done' ? '—' : `<button class="btn secondary sm" onclick="modActions.resolve('requests','${encodeURIComponent(key)}','done')">Mark done</button>`}</td>
  </tr>`);
  const reportRows = Object.entries(reports || {}).map(([key, r]) => `<tr>
    <td><b>${esc(r.movieTitle || r.movieId || '')}</b></td><td>${esc(r.quality || '')}</td>
    <td>${statusBadge(r.status || 'pending')}</td>
    <td>${r.status === 'fixed' ? '—' : `<button class="btn secondary sm" onclick="modActions.resolve('reports/broken_links','${encodeURIComponent(key)}','fixed')">Mark fixed</button>`}</td>
  </tr>`);
  const commentCount = Object.values(comments || {}).reduce((n, list) => n + (list && typeof list === 'object' ? Object.keys(list).length : 0), 0);

  host.innerHTML = `<div class="card-head"><h2>Requests</h2></div>` +
    table(['Title', 'Requester', 'Status', 'Action'], reqRows) +
    `<div class="card-head" style="margin-top:20px"><h2>Broken-link reports</h2></div>` +
    table(['Title', 'Quality', 'Status', 'Action'], reportRows) +
    `<div class="card-head" style="margin-top:20px"><h2>Comments</h2></div>` +
    `<p style="color:var(--text-3)">${commentCount} comment threads. Reply and delete tools remain in the classic panel.</p>` +
    `<a class="btn secondary" href="/admin/index.html">Open moderation tools</a>`;
}

async function resolve(root, key, status) {
  const path = root + '/' + decodeURIComponent(key) + '/status';
  const { ok, data } = await api('/api/admin/db?path=' + encodeURIComponent(path), {
    method: 'PUT',
    body: JSON.stringify(status),
  });
  if (!ok) return toast(data.error || 'Update failed.', 'error');
  toast('Marked as ' + status + '.');
  loadModeration();
}

// ------------------------------------------------------------------- PEOPLE
async function loadPeople() {
  const host = document.getElementById('placeholder-people');
  if (!host) return;
  host.innerHTML = skeletonLines(6);
  const users = await db('users');
  const list = users && typeof users === 'object' ? Object.entries(users) : [];
  host.innerHTML = `<div class="filterbar">
      <a class="btn" href="/admin/team.html" data-permission="team.read">Manage team &amp; roles</a>
      <a class="btn secondary" href="/admin/index.html">Open classic panel</a>
    </div>` + table(['User', 'Email', 'Joined'], list.slice(0, 100).map(([id, u]) => `<tr>
      <td>${esc(u.displayName || u.name || id)}</td>
      <td>${esc(u.email || '')}</td>
      <td>${esc(formatDate(u.createdAt || u.joinedAt))}</td>
    </tr>`));
}

// --------------------------------------------------------------------- AUDIT
async function loadAudit() {
  const host = document.getElementById('placeholder-audit');
  if (!host) return;
  host.innerHTML = skeletonLines(6);
  const { ok, data } = await api('/api/admin/audit?limit=100');
  if (!ok) { host.innerHTML = emptyState('Unavailable', data.error || 'Could not load the audit log.'); return; }
  const entries = data.entries || [];
  host.innerHTML = `<div class="filterbar">
      <input id="auditSearch" placeholder="Filter by action, actor or resource…" aria-label="Filter audit log">
      <button class="btn secondary" onclick="modActions.renderAuditRows(document.getElementById('auditSearch').value)">Filter</button>
    </div><div id="auditRows"></div>`;
  window.__auditEntries = entries;
  renderAuditRows('');
}

function renderAuditRows(query) {
  const host = document.getElementById('auditRows');
  if (!host) return;
  const q = String(query || '').toLowerCase();
  const entries = (window.__auditEntries || []).filter((e) =>
    !q || [e.action, e.actorEmail, e.resourceId, e.status].join(' ').toLowerCase().includes(q));
  host.innerHTML = table(['When', 'Action', 'Actor', 'Role', 'Status', 'Resource'], entries.map((e) => `<tr>
    <td>${esc(formatDate(e.createdAt, true))}</td>
    <td><b>${esc(e.action)}</b></td>
    <td>${esc(e.actorEmail || 'system')}</td>
    <td>${esc(e.actorRole || '—')}</td>
    <td><span class="badge ${e.status === 'failure' || e.status === 'denied' ? 'danger' : 'success'}">${esc(e.status)}</span></td>
    <td>${esc(e.resourceId || '')}</td>
  </tr>`));
}

// ---------------------------------------------------------------- SUBTITLES
async function loadSubtitles() {
  const host = document.getElementById('placeholder-subtitles');
  if (!host) return;
  host.innerHTML = skeletonLines(6);
  const { ok, data } = await api('/api/admin/subtitles');
  if (!ok) { host.innerHTML = emptyState('Unavailable', data.error || 'Could not load submissions.'); return; }
  const canReview = !!data.canReview;
  const isSubber = state.me?.role === 'subber';

  const form = isSubber ? `<div class="card" style="margin-bottom:16px">
    <div class="card-head"><h2>Submit a subtitle</h2></div>
    <div class="field"><label for="subMovieId">Movie / series ID or slug</label><input id="subMovieId"></div>
    <div class="field"><label for="subMovieTitle">Display title</label><input id="subMovieTitle"></div>
    <div class="field"><label for="subFileUrl">Subtitle file URL</label><input id="subFileUrl" placeholder="https://…"></div>
    <div class="field"><label for="subLanguage">Language</label><input id="subLanguage" value="Sinhala"></div>
    <div class="field"><label for="subSource">Source / group</label><input id="subSource"></div>
    <button class="btn" onclick="modActions.submitSubtitle()">Submit for review</button>
    <div style="margin-top:10px"><a class="btn secondary" href="/admin/sub.html">Open subtitle cleaner</a></div>
  </div>` : `<div style="margin-bottom:16px"><a class="btn secondary" href="/admin/sub.html">Open subtitle cleaner</a></div>`;

  const rows = (data.submissions || []).map((s) => `<tr>
    <td><b>${esc(s.movieTitle || s.movieId)}</b><div style="color:var(--text-3);font-size:10px">${esc(s.language || '')}</div></td>
    <td>${esc(s.submittedByEmail || '')}</td>
    <td>${statusBadge(s.status)}</td>
    <td>${esc(formatDate(s.createdAt))}</td>
    <td>${canReview && s.status === 'pending'
      ? `<button class="btn sm" onclick="modActions.reviewSubtitle('${encodeURIComponent(s.id)}','approve')">Approve</button>
         <button class="btn danger sm" onclick="modActions.reviewSubtitle('${encodeURIComponent(s.id)}','reject')">Reject</button>`
      : (s.reviewNote ? esc(s.reviewNote) : '—')}</td>
  </tr>`);

  host.innerHTML = form + table(['Title', 'Submitted by', 'Status', 'When', 'Review'], rows);
}

async function submitSubtitle() {
  const body = {
    movieId: document.getElementById('subMovieId')?.value,
    movieTitle: document.getElementById('subMovieTitle')?.value,
    fileUrl: document.getElementById('subFileUrl')?.value,
    language: document.getElementById('subLanguage')?.value,
    source: document.getElementById('subSource')?.value,
  };
  const { ok, data } = await api('/api/admin/subtitles', { method: 'POST', body: JSON.stringify(body) });
  if (!ok) return toast(data.error || 'Submission failed.', 'error');
  toast('Subtitle submitted.');
  loadSubtitles();
}

async function reviewSubtitle(id, action) {
  const reason = action === 'reject' ? window.prompt('Reason for rejection:') || '' : '';
  const { ok, data } = await api('/api/admin/subtitles', {
    method: 'POST',
    body: JSON.stringify({ action, id: decodeURIComponent(id), reason }),
  });
  if (!ok) return toast(data.error || 'Review failed.', 'error');
  toast(action === 'approve' ? 'Subtitle approved.' : 'Subtitle rejected.');
  loadSubtitles();
}

// ------------------------------------------------------------------ register
window.modActions = { renderContent, deleteMovie, resolve, renderAuditRows, submitSubtitle, reviewSubtitle };
window.AdminViews = window.AdminViews || {};
window.AdminViews.content = { load: loadContent };
window.AdminViews.moderation = { load: loadModeration };
window.AdminViews.people = { load: loadPeople };
window.AdminViews.audit = { load: loadAudit };
window.AdminViews.subtitles = { load: loadSubtitles };
