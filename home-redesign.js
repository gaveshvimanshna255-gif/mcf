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

// Search, menu and login live in a bottom bar; "Studios" takes their old place on top.
(function(){
  const icons = document.querySelector('#mainTopnav .nav-icons');
  const search = document.querySelector('#mainTopnav .nav-icon-btn.search');
  const menu = document.querySelector('#mainTopnav .nav-icon-btn.menu');
  const account = document.getElementById('accountSlot');
  if (!icons || !search || !menu || !account) return;
  const bar = document.createElement('nav');
  bar.className = 'mm-bar'; bar.setAttribute('aria-label', 'Quick menu');
  bar.innerHTML = '<a class="mm-tab" href="/"><svg viewBox="0 0 24 24"><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/></svg>Home</a>';
  [[search, 'Search']].forEach(([btn, label]) => {
    btn.className = 'mm-tab ' + label.toLowerCase();
    btn.append(label);
    bar.append(btn);
  });
  bar.insertAdjacentHTML('beforeend', '<a class="mm-tab studios" href="/universe"><svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="12" rx="2"/><path d="M3 8l2-4 14 0 2 4M9 4l2 4M14 4l2 4"/></svg>Studios</a>');
  bar.append(account);
  document.body.append(bar);
  icons.insertAdjacentHTML('beforeend', '<a class="mm-studio" href="/universe">Studios</a>');
  icons.append(menu); // menu stays on top, right of Studios
})();
