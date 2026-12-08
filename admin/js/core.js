// ============================================================================
// Movie Mania LK — Admin app core
// Session bootstrap, API helper, routing, feedback, and shared utilities.
// ============================================================================

const TOKEN_KEY = 'cf_admin_token';
const CSRF_KEY = 'cf_admin_csrf';

export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function token() {
  try {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';
  } catch (_) {
    return '';
  }
}

export function csrfToken() {
  try {
    return localStorage.getItem(CSRF_KEY) || sessionStorage.getItem(CSRF_KEY) || '';
  } catch (_) {
    return '';
  }
}

export function formatNumber(value) {
  const n = Number(value || 0);
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

export function formatDate(value, withTime = false) {
  if (!value) return '—';
  try {
    const d = new Date(value);
    return d.toLocaleString('en-GB', withTime
      ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: '2-digit', month: 'short', year: 'numeric' });
  } catch (_) {
    return String(value);
  }
}

export async function api(path, options = {}) {
  const csrf = csrfToken();
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token(),
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      ...(options.headers || {}),
    },
  });
  let data = {};
  try { data = await res.json(); } catch (_) {}
  if (res.status === 401) {
    location.replace('/admin/');
    throw new Error('Session expired');
  }
  return { ok: res.ok, status: res.status, data };
}

export function toast(message, type = 'ok') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast ' + (type === 'error' ? 'error' : type === 'warn' ? 'warn' : '');
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

export function confirmDialog(message, title = 'Are you sure?') {
  return new Promise((resolve) => {
    const overlay = document.getElementById('confirmOverlay');
    if (!overlay) { resolve(window.confirm(message)); return; }
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    overlay.classList.add('show');
    const done = (value) => {
      overlay.classList.remove('show');
      yes.onclick = no.onclick = null;
      resolve(value);
    };
    const yes = document.getElementById('confirmYes');
    const no = document.getElementById('confirmNo');
    yes.onclick = () => done(true);
    no.onclick = () => done(false);
  });
}

export function skeletonLines(count = 4) {
  return Array.from({ length: count }, () => '<div class="skeleton line"></div>').join('');
}

export function emptyState(title, detail = '', icon = '◇') {
  return `<div class="empty"><div class="icon">${icon}</div><b>${esc(title)}</b><div>${esc(detail)}</div></div>`;
}

// ---------------------------------------------------------------- app state
export const state = { me: null, currentView: 'overview' };

const VIEW_TITLES = {
  overview: 'Overview',
  content: 'Content',
  subtitles: 'Subtitles',
  moderation: 'Moderation',
  people: 'People',
  operations: 'Operations',
  settings: 'Settings',
  audit: 'Audit log',
};

export async function navigate(view) {
  const section = document.getElementById('view-' + view);
  if (!section) return;
  state.currentView = view;
  document.querySelectorAll('.view').forEach((el) => el.classList.remove('active'));
  section.classList.add('active');
  document.querySelectorAll('.nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.view === view);
  });
  const title = document.getElementById('pageTitle');
  if (title) title.textContent = VIEW_TITLES[view] || view;
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('drawerScrim')?.classList.remove('show');

  const loader = window.AdminViews?.[view]?.load;
  if (loader) {
    try { await loader(); } catch (err) { toast(err.message || 'Could not load this view.', 'error'); }
  }
}

function applyRoleVisibility() {
  const role = state.me?.role;
  document.querySelectorAll('[data-permission]').forEach((el) => {
    const allowed = (window.AdminPermissions?.has?.(state.me, el.dataset.permission));
    if (!allowed) el.remove();
  });
  document.querySelectorAll('[data-role]').forEach((el) => {
    if (!el.dataset.role.split(',').includes(role)) el.remove();
  });
  const rolePill = document.getElementById('rolePill');
  if (rolePill) rolePill.textContent = role || '';
  const who = document.getElementById('whoLabel');
  if (who) who.textContent = state.me?.email || '';
}

export async function logout() {
  try { await api('/api/admin/auth', { method: 'POST', body: JSON.stringify({ action: 'logout' }) }); } catch (_) {}
  try { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); } catch (_) {}
  location.replace('/admin/');
}

export async function initApp() {
  const { ok, data } = await api('/api/admin/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'session' }),
  });
  if (!ok || !data.valid) { location.replace('/admin/'); return; }

  state.me = data.user;
  applyRoleVisibility();

  document.querySelectorAll('.nav-item[data-view]').forEach((el) => {
    el.addEventListener('click', (e) => { e.preventDefault(); navigate(el.dataset.view); });
  });
  document.getElementById('logoutBtn')?.addEventListener('click', logout);
  document.getElementById('menuBtn')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.add('open');
    document.getElementById('drawerScrim')?.classList.add('show');
  });
  document.getElementById('drawerScrim')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('drawerScrim')?.classList.remove('show');
  });

  const hash = (location.hash || '#overview').replace('#', '');
  await navigate(['overview', 'content', 'subtitles', 'moderation', 'people', 'operations', 'settings', 'audit'].includes(hash) ? hash : 'overview');

  if (data.user?.mustChangePassword) {
    toast('Change your temporary password before continuing.', 'warn');
  }
}

window.AdminApp = { state, api, esc, toast, navigate, confirmDialog, formatNumber, formatDate, skeletonLines, emptyState, initApp, logout };
