// ============================================================================
// Overview dashboard module
// Reads KPIs from the same RTDB paths the classic panel uses.
// ============================================================================

import { api, esc, toast, formatNumber, formatDate, state, skeletonLines, emptyState } from './core.js';

let chart = null;

async function get(path) {
  const { ok, data } = await api('/api/admin/db?path=' + encodeURIComponent(path));
  return ok ? data : null;
}

function count(value) {
  if (value == null) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'object') return Object.keys(value).length;
  return 0;
}

function sum(value, fields = ['views', 'downloads_count']) {
  if (!value || typeof value !== 'object') return 0;
  return Object.values(value).reduce((total, row) => {
    if (typeof row === 'number') return total + row;
    return total + fields.reduce((s, f) => s + Number(row?.[f] || 0), 0);
  }, 0);
}

function lastDays(map, days = 7, field) {
  const entries = Object.entries(map || {}).sort(([a], [b]) => String(a).localeCompare(String(b)));
  const slice = entries.slice(-days);
  return {
    labels: slice.map(([key]) => String(key).slice(-5)),
    values: slice.map(([, value]) => {
      if (typeof value === 'number') return value;
      if (field) return Number(value?.[field] || 0);
      return count(value);
    }),
  };
}

function stat(label, value, sub, tone = '') {
  return `<div class="stat-card ${tone}">
    <div class="stat-label">${esc(label)}</div>
    <div class="stat-value">${esc(value)}</div>
    <div class="stat-sub">${esc(sub)}</div>
  </div>`;
}

async function loadChart(series) {
  const canvas = document.getElementById('overviewChart');
  if (!canvas || typeof Chart === 'undefined') return;
  const config = {
    type: 'line',
    data: {
      labels: series.labels,
      datasets: [{
        label: 'Views',
        data: series.values,
        borderColor: '#e8262a',
        backgroundColor: 'rgba(232,38,42,.12)',
        borderWidth: 2,
        fill: true,
        tension: 0.35,
        pointRadius: 2,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#7c8696', font: { size: 10 } } },
        y: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#7c8696', font: { size: 10 }, callback: (v) => formatNumber(v) } },
      },
    },
  };
  if (chart) { chart.data = config.data; chart.update(); } else { chart = new Chart(canvas, config); }
}

async function loadActivity() {
  const host = document.getElementById('recentActivity');
  if (!host) return;
  if (state.me?.role !== 'owner') {
    host.innerHTML = emptyState('Owner-only view', 'The full audit log is available to Owners.', '▤');
    return;
  }
  const { ok, data } = await api('/api/admin/audit?limit=8');
  if (!ok || !(data.entries || []).length) {
    host.innerHTML = emptyState('No activity yet', 'Actions will appear here as your team works.', '◷');
    return;
  }
  host.innerHTML = `<div class="table-wrap"><table class="data"><thead><tr>
    <th>When</th><th>Action</th><th>Actor</th><th>Status</th>
  </tr></thead><tbody>${data.entries.map((e) => `<tr>
    <td>${esc(formatDate(e.createdAt, true))}</td>
    <td><b>${esc(e.action)}</b>${e.resourceId ? `<div style="color:var(--text-3);font-size:10px">${esc(e.resourceId)}</div>` : ''}</td>
    <td>${esc(e.actorEmail || 'system')}</td>
    <td><span class="badge ${e.status === 'failure' || e.status === 'denied' ? 'danger' : 'success'}">${esc(e.status)}</span></td>
  </tr>`).join('')}</tbody></table></div>`;
}

export async function load() {
  const statsHost = document.getElementById('overviewStats');
  if (statsHost) statsHost.innerHTML = '<div class="stat-grid">' + skeletonLines(8) + '</div>';

  const [movies, users, requests, reports, analytics] = await Promise.all([
    get('movies'), get('users'), get('requests'),
    get('reports/broken_links'), get('analytics/viewsDaily'),
  ]);

  const movieList = movies && typeof movies === 'object' ? Object.values(movies) : [];
  const totalViews = movieList.reduce((s, m) => s + Number(m?.views || 0), 0);
  const pending = requests && typeof requests === 'object'
    ? Object.values(requests).filter((r) => r?.status !== 'done').length
    : 0;
  const openReports = reports && typeof reports === 'object'
    ? Object.values(reports).filter((r) => r?.status !== 'fixed').length
    : 0;

  const cards = [
    stat('Titles', formatNumber(movieList.length), 'in catalog', ''),
    stat('Total views', formatNumber(totalViews), 'all time', 'blue'),
    stat('Registered users', formatNumber(count(users)), 'accounts', 'green'),
    stat('Pending requests', formatNumber(pending), 'awaiting action', 'gold'),
    stat('Open reports', formatNumber(openReports), 'broken links', ''),
  ];
  if (statsHost) statsHost.innerHTML = `<div class="stat-grid">${cards.join('')}</div>`;

  await loadChart(lastDays(analytics, 7));
  await loadActivity();
}

window.AdminViews = window.AdminViews || {};
window.AdminViews.overview = { load };
