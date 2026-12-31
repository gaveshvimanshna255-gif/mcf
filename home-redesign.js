let rdYear = '', rdSort = 'latest';
filterToQuery = function(){
  let q = currentFilter === 'all' ? '' : (currentFilter === 'movie' || currentFilter === 'series') ? '&type=' + currentFilter : '&genre=' + encodeURIComponent(currentFilter);
  if (rdYear) q += '&year=' + rdYear;
  if (rdSort !== 'latest') q += '&sort=' + rdSort;
  return q;
};
cacheKeyForFilter = () => ['cf_movies_cache', currentFilter, rdYear, rdSort, getResponsiveLimit()].join('_');
cardHTML = function(m){
  const tv = m.type && m.type !== 'movie', rated = parseFloat(m.rating) > 0;
  const q = rated ? String(m.quality || 'HD').toUpperCase() : 'NEW';
  const last = tv && Array.isArray(m.seasons) ? m.seasons[m.seasons.length - 1] : null;
  let st = '';
  if (last) {
    const n = last.season || m.seasons.length, ep = last.episodeCount || (Array.isArray(last.episodes) ? last.episodes.length : last.episodes) || '';
    st = String(m.seriesStatus).toLowerCase() === 'complete'
      ? `<span class="rd-st done">S${esc(n)} Complete</span>`
      : `<span class="rd-st">● Ongoing S${esc(n)}${ep ? 'E' + esc(ep) : ''}</span>`;
  }
  return `<div class="movie-card rd-card" data-id="${escAttr(m.id)}" data-type="${tv ? 'series' : 'movie'}" onclick="openDetail(this)">
    <div class="rd-p"><img src="${escAttr(m.poster || '')}" alt="${escAttr(m.title || '')}" loading="lazy">
    <span class="rd-tag ${escAttr(q.toLowerCase())}">${esc(q)}</span>${rated ? `<span class="rd-rate">★ ${ratingText(m)}</span>` : ''}${st}
    <div class="rd-t">${esc(m.title || 'Untitled')}</div></div>
    <div class="rd-m">${esc(m.year || '')} · ${esc(genreList(m)[0] || '')}</div></div>`;
};
buildHeroSlider = function(){
  const wrap = document.getElementById('heroSlidesWrap'), dots = document.getElementById('heroDots');
  heroMovies = [...MOVIES.filter(m => m.featured), ...MOVIES.filter(m => !m.featured)].slice(0, 6);
  if (!wrap || !dots || !heroMovies.length) return;
  const skel = document.getElementById('heroSkel'); if (skel) skel.style.display = 'none';
  wrap.innerHTML = heroMovies.map((m, i) => `<div class="hero-slide${i ? '' : ' active'}" data-idx="${i}" id="heroSlide${i}">
    <div class="rd-bg" style="background-image:url('${escAttr(encodeURI(m.backdrop || m.poster || '').replace(/'/g, '%27'))}')"></div>
    <div class="rd-hero"><img src="${escAttr(m.poster || '')}" alt=""><div>
    <small>${m.type && m.type !== 'movie' ? 'TV SERIES' : 'MOVIE'} · NEW RELEASE</small><h1>${esc(m.title || 'Untitled')}</h1>
    <p>${esc([m.year, ...genreList(m).slice(0, 2)].filter(Boolean).join(' · '))}</p>
    <button type="button" onclick="openDetailById('${escAttr(m.id)}')">▶ Watch Now</button></div></div></div>`).join('');
  dots.innerHTML = heroMovies.map((_, i) => `<span class="dot${i ? '' : ' active'}" onclick="goHeroSlide(${i})"></span>`).join('');
  heroIdx = 0; startHeroTimer();
};
const rdAccount = renderAccountSlot;
renderAccountSlot = function(){
  rdAccount();
  const slot = document.getElementById('accountSlot');
  if (slot && !currentUser) slot.innerHTML = '<button class="mm-tab" onclick="openAuthModal()"><svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>Login</button>';
  else if (slot) slot.insertAdjacentHTML('beforeend', '<span class="mm-me">Profile</span>');
};
(function(){
  const t = document.querySelector('.logo-title'); if (t) t.innerHTML = 'MOVIE<span>MANIA .lk</span>';
  const row = document.querySelector('.filter-row'), years = [];
  for (let y = new Date().getFullYear(); y >= 2000; y--) years.push(`<option>${y}</option>`);
  row.insertAdjacentHTML('afterend', `<div class="rd-selects"><select id="rdYear" aria-label="Year"><option value="">All Years</option>${years.join('')}</select>
    <select id="rdSort" aria-label="Sort"><option value="latest">Latest</option><option value="rating">Top Rated</option><option value="title">A–Z</option></select></div>`);
  const reload = () => { rdYear = document.getElementById('rdYear').value; rdSort = document.getElementById('rdSort').value;
    filterGrid(currentFilter, document.querySelector('.filter-pill.active')); };
  document.getElementById('rdYear').onchange = reload;
  document.getElementById('rdSort').onchange = reload;
  renderAccountSlot();
  if (MOVIES.length) { renderGrid(); buildHeroSlider(); }
})();

// Card tap loader: dim poster + M logo + spinning ring, then open after 1.8s
const rdOpen = openDetail;
let rdBusy = false;
openDetail = function(el){
  const poster = el && el.querySelector && el.querySelector('.rd-p');
  if (!poster) return rdOpen.apply(this, arguments);
  if (rdBusy) return;
  rdBusy = true;
  poster.insertAdjacentHTML('beforeend', '<div class="rd-load" role="status" aria-label="Loading"><i></i><b>M</b></div>');
  setTimeout(() => {
    rdBusy = false;
    const o = poster.querySelector('.rd-load'); if (o) o.remove();
    rdOpen(el);
  }, 1800);
};

// Search box: eyes that follow mouse/touch + title counts
(function(){
  const input = document.getElementById('searchPopupInput'), popup = document.getElementById('searchPopup');
  if (!input || !popup) return;
  const box = document.createElement('div'); box.className = 'rd-search';
  input.before(box); box.append(input);
  box.insertAdjacentHTML('beforeend', '<span class="rd-eyes" aria-hidden="true"><span><i></i></span><span><i></i></span></span>');
  popup.querySelector('.search-popup-head').insertAdjacentHTML('afterend',
    '<div class="rd-counts">' + [['all','All Titles'],['movie','Movies'],['series','TV Series']].map(([k,l]) => `<div><b id="rdN-${k}">–</b>${l}</div>`).join('') + '</div>');
  const eyes = box.querySelector('.rd-eyes');
  const look = e => {
    if (!popup.classList.contains('open')) return;
    const p = e.touches ? e.touches[0] : e;
    eyes.querySelectorAll('span').forEach(eye => {
      const r = eye.getBoundingClientRect();
      const dx = p.clientX - r.left - r.width / 2, dy = p.clientY - r.top - r.height / 2;
      const k = Math.min(4, Math.hypot(dx, dy)) / (Math.hypot(dx, dy) || 1);
      eye.firstChild.style.transform = `translate(${dx * k}px,${dy * k}px)`;
    });
  };
  ['pointermove','pointerdown','touchmove'].forEach(t => document.addEventListener(t, look, {passive:true}));
  const sync = () => eyes.classList.toggle('hide', input.value.length > 0);
  input.addEventListener('input', sync);
  let loaded = false;
  const count = async type => {
    const r = await fetch('/api/movies?limit=1&type=' + type, {headers:{'X-Frontend-Access':'true'}});
    if (!r.ok) throw new Error(r.status);
    return (await r.json()).total;
  };
  new MutationObserver(async () => {
    if (!popup.classList.contains('open')) return;
    sync();
    if (loaded) return;
    loaded = true;
    try {
      const [m, s] = await Promise.all([count('movie'), count('series')]);
      [['all', m + s], ['movie', m], ['series', s]].forEach(([k, n]) => document.getElementById('rdN-' + k).textContent = n);
    } catch (_) { loaded = false; }
  }).observe(popup, {attributes:true, attributeFilter:['class']});
})();

// Premium login popup
(function(){
  const modal = document.getElementById('authModal');
  if (!modal) return;
  const sheet = modal.querySelector('.auth-sheet'), tabs = sheet.querySelector('.auth-tabs');
  tabs.insertAdjacentHTML('beforebegin', '<button type="button" class="rd-x" aria-label="Close" onclick="closeAuthModal()">✕</button><div class="rd-mark">M</div><h2 id="rdHi">Welcome Back</h2><p id="rdSub">Sign in to continue your movie experience.</p>');
  ['loginPassword','regPassword'].forEach(id => {
    const inp = document.getElementById(id); if (!inp) return;
    const wrap = document.createElement('div'); wrap.className = 'rd-pw'; inp.before(wrap); wrap.append(inp);
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Show';
    b.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; };
    wrap.append(b);
  });
  const status = document.getElementById('loginStatus');
  status.insertAdjacentHTML('beforebegin', '<button type="button" class="rd-forgot">Forgot Password?</button>');
  sheet.querySelector('.rd-forgot').onclick = async function(){
    const email = document.getElementById('loginEmail').value.trim();
    if (!email) { status.textContent = 'Enter your email first'; return; }
    this.disabled = true;
    try {
      const r = await fetch('/api/auth', {method:'POST', headers:{'Content-Type':'application/json','X-Frontend-Access':'true'}, body:JSON.stringify({action:'reset', email})});
      status.textContent = r.ok ? 'Reset link sent. Check your email.' : 'Could not send the reset email.';
    } catch (_) { status.textContent = 'Network error. Try again.'; }
    this.disabled = false;
  };
  document.getElementById('loginBtn').textContent = 'Sign In';
  const swap = switchAuthTab;
  switchAuthTab = function(tab){
    swap(tab);
    document.getElementById('rdHi').textContent = tab === 'login' ? 'Welcome Back' : 'Create Account';
    document.getElementById('rdSub').textContent = tab === 'login' ? 'Sign in to continue your movie experience.' : 'Join MovieManiaLK in a few seconds.';
  };
})();

// Search, menu and login live in a bottom bar; the menu button stays on top.
(function(){
  const icons = document.querySelector('#mainTopnav .nav-icons');
  const search = document.querySelector('#mainTopnav .nav-icon-btn.search');
  const menu = document.querySelector('#mainTopnav .nav-icon-btn.menu');
  const account = document.getElementById('accountSlot');
  if (!icons || !search || !menu || !account) return;
  const bar = document.createElement('nav');
  bar.className = 'mm-bar'; bar.setAttribute('aria-label', 'Quick menu');
  bar.innerHTML = '<a class="mm-tab" href="/"><svg viewBox="0 0 24 24"><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/></svg>Home</a>';
  search.className = 'mm-tab search';
  search.setAttribute('aria-label', 'Search or request');
  search.innerHTML = '<span><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="7"/><path d="m21 21-5.5-5.5M10.5 7.5v6M7.5 10.5h6"/></svg></span>Search · Request';
  bar.append(search);
  bar.append(account);
  document.body.append(bar);
  icons.append(menu); // menu stays on top
})();

// Updates bell: new titles and requests
(function(){
  const icons = document.querySelector('#mainTopnav .nav-icons');
  if (!icons) return;
  const HDR = { headers: { 'X-Frontend-Access': 'true', 'X-Verified': 'true' } };
  const svg = p => '<svg viewBox="0 0 24 24">' + p + '</svg>';
  const KIND = {
    mv: ['අලුත් Movie', 'Admin', 'අලුත් movie එකක් දැම්මා:', '#ef3340', '<path d="M3 8h18v12H3zM3 7l2-4h3L6 7zm6 0 2-4h3l-2 4zm6 0 2-4h4v4z"/>'],
    tv: ['අලුත් TV', 'Admin', 'අලුත් series එකක් දැම්මා:', '#8b5cf6', '<path d="M3 6h18v12H3zM8 20h8v2H8zM8 2l4 4 4-4 1 1-4 4h-2L7 3z"/>'],
    req: ['Request', '', 'ඉල්ලුවා', '#f97316', '<path fill-rule="evenodd" d="M4 3h16v14H9l-5 4zM11 6v3H8v2h3v3h2v-3h3V9h-3V6z"/>'],
    ok: ['දැන් තියෙනවා', 'Admin', 'ඉල්ලපු එක දැම්මා:', '#14b8a6', '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.5 14.5-4-4L8 11l2.500 2.500L16 8l1.500 1.500z"/>']
  };
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  let seen = load('mm_feed_seen', 0), read = load('mm_feed_read', []), items = [], fetched = 0, busy = false;

  icons.insertAdjacentHTML('afterbegin', '<button type="button" class="mm-bell" aria-label="Updates">' + svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9M10 21h4"/>') + '<span hidden></span></button>');
  const bell = icons.querySelector('.mm-bell'), badge = bell.querySelector('span');
  document.body.insertAdjacentHTML('beforeend', '<div class="mm-feed-shade" hidden></div><section class="mm-feed" hidden><header><h2>අලුත් දේවල්</h2><button type="button" class="all">ඔක්කොම බැලුවා</button><button type="button" class="x" aria-label="Close">&times;</button></header><div class="list"></div></section>');
  const shade = document.querySelector('.mm-feed-shade'), panel = document.querySelector('.mm-feed'), list = panel.querySelector('.list');

  const unread = it => it.time > seen && !read.includes(it.key);
  const ago = t => { const m = Math.max(1, Math.floor((Date.now() - t) / 60000)); return m < 60 ? 'විනාඩි ' + m + 'කට කලින්' : m < 1440 ? 'පැය ' + Math.floor(m / 60) + 'කට කලින්' : m < 2880 ? 'ඊයේ' : 'දවස් ' + Math.floor(m / 1440) + 'කට කලින්'; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function count(){
    const n = items.filter(unread).length;
    badge.textContent = n > 9 ? '9+' : n; badge.hidden = !n;
  }
  function draw(){
    list.textContent = '';
    if (!items.length) list.append(el('p', 'empty', busy ? 'Loading...' : 'අලුත් දෙයක් නැහැ'));
    items.forEach(it => {
      const k = KIND[it.kind], row = el('button', 'it' + (unread(it) ? ' un' : ''));
      row.type = 'button'; row.style.setProperty('--c', k[3]);
      const ic = el('span', 'ic'); ic.innerHTML = svg(k[4]);
      const tx = el('span', 'tx'), meta = el('span', 'meta');
      tx.append(el('b', k[1] ? 'ad' : '', k[1] || it.who), ' ' + k[2] + ' ', el('b', '', '"' + it.title + '"'));
      meta.append(el('span', 'tag', k[0]), el('span', '', ago(it.time)));
      tx.append(meta); row.append(ic, tx);
      row.onclick = () => {
        if (!read.includes(it.key)) { read = read.concat(it.key).slice(-100); save('mm_feed_read', read); }
        if (it.url) location.href = it.url; else { count(); draw(); }
      };
      list.append(row);
    });
  }
  async function refresh(){
    if (busy || Date.now() - fetched < 60000) return;
    busy = true;
    const get = u => fetch(u, HDR).then(r => r.ok ? r.json() : null).catch(() => null);
    const [mv, rq] = await Promise.all([get('/api/movies?limit=20'), get('/api/requests')]);
    busy = false;
    if (mv || rq) fetched = Date.now();
    const urls = {}, out = [];
    ((mv && mv.movies) || []).forEach(m => {
      const isTv = /tv|series|show/i.test(m.type || '');
      const url = (isTv ? '/tv/' : '/movie/') + encodeURIComponent(m.id) + '-sinhala-subtitles';
      urls[String(m.title).toLowerCase()] = url;
      if (m.addedAt) out.push({ key: 'm' + m.id, kind: isTv ? 'tv' : 'mv', title: m.title, time: m.addedAt, url });
    });
    (Array.isArray(rq) ? rq : []).forEach(r => {
      const done = r.status === 'done';
      if (!r.movie || !r.time || (!done && r.status && r.status !== 'pending')) return;
      out.push({ key: (done ? 'd' : 'r') + r.id, kind: done ? 'ok' : 'req', title: r.movie, who: String(r.user || 'කෙනෙක්').trim().split(/[\s@]+/)[0], time: (done && r.doneAt) || r.time, url: done ? urls[String(r.movie).toLowerCase()] : '' });
    });
    if (out.length) items = out.sort((a, b) => b.time - a.time).slice(0, 30);
    count(); if (!panel.hidden) draw();
  }
  const close = () => { panel.hidden = shade.hidden = true; };
  bell.onclick = () => {
    if (!panel.hidden) return close();
    panel.hidden = shade.hidden = false; refresh(); draw();
  };
  shade.onclick = panel.querySelector('.x').onclick = close;
  panel.querySelector('.all').onclick = () => { seen = Date.now(); read = []; save('mm_feed_seen', seen); save('mm_feed_read', read); count(); draw(); };
  setTimeout(refresh, 2500);
})();

// Search and Request in one place: whatever isn't on the site can be requested from the search box
(function(){
  const popup = document.getElementById('searchPopup');
  const input = document.getElementById('searchPopupInput');
  if (!popup || !input) return;
  popup.insertAdjacentHTML('beforeend', '<div class="mm-req" hidden><p></p><button type="button">Request කරන්න</button><div class="list"></div></div>');
  const box = popup.querySelector('.mm-req'), note = box.querySelector('p'), go = box.querySelector('button'), list = box.querySelector('.list');
  let seq = 0;
  const reset = () => { seq++; list.textContent = ''; go.hidden = false; };
  input.addEventListener('input', () => {
    const q = input.value.trim();
    reset();
    box.hidden = !q;
    note.textContent = 'හොයන එක නැද්ද? "' + q + '" request කරන්න.';
  });
  // the popup clears its input on every open
  new MutationObserver(() => { if (!input.value) { reset(); box.hidden = true; } })
    .observe(popup, { attributes: true, attributeFilter: ['class'] });

  async function find(){
    const q = input.value.trim();
    if (!q) return;
    const mine = ++seq;
    go.hidden = true;
    note.textContent = 'හොයනවා...';
    try {
      const data = await tmdbFetch('/search/multi?query=' + encodeURIComponent(q) + '&include_adult=false');
      if (mine !== seq) return;
      const found = (data.results || []).filter(r => r.media_type === 'movie' || r.media_type === 'tv').slice(0, 8);
      note.textContent = found.length ? 'ඕන එක ඔබන්න' : 'හොයාගන්න බැරි වුණා. නම වෙනස් කරලා බලන්න.';
      found.forEach(r => {
        const title = r.title || r.name || '';
        const year = (r.release_date || r.first_air_date || '').slice(0, 4);
        const row = document.createElement('button'); row.type = 'button'; row.className = 'row';
        const img = document.createElement('img'); img.alt = ''; if (r.poster_path) img.src = TMDB_IMG + 'w92' + r.poster_path;
        const text = document.createElement('span'); text.textContent = title;
        const meta = document.createElement('small'); meta.textContent = (r.media_type === 'tv' ? 'TV Series' : 'Movie') + (year ? ' · ' + year : '');
        text.append(meta); row.append(img, text);
        row.onclick = () => { closeSearchPopup(); openRequestModal(title, r.id, r.media_type, r.poster_path || ''); };
        list.append(row);
      });
    } catch (_) {
      if (mine !== seq) return;
      note.textContent = 'Search එක fail වුණා. ආයේ උත්සාහ කරන්න.'; go.hidden = false;
    }
  }
  go.onclick = () => adGate('request', find);
})();
