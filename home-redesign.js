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
  if (slot && !currentUser) slot.innerHTML = '<button class="rd-login" onclick="openAuthModal()">Login</button>';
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
