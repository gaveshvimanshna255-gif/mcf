/* Movie details page restyle helper: builds the 16:9 hero, meta chips, share button and stats row
   from the data renderMovie() already put in the page. Safe to remove: the page still works without it. */
(function () {
  var root = document.getElementById('movieContent');
  if (!root) return;
  var I = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>'
  };
  var busy = false;

  function tidy() {
    var facts = root.querySelectorAll('.dp-fact');
    for (var i = 0; i < facts.length; i++) {
      var b = facts[i].querySelector('b');
      if (b && /^\s*year\b/i.test(b.textContent)) facts[i].classList.add('cv-hide');
    }
    var rate = root.querySelector('.dp-badge-rate');
    if (rate) {
      var rt = rate.textContent, num = rt.replace(/^\s*(TMDB|IMDb)\s*:?\s*/i, '');
      if (num !== rt) rate.textContent = num;   // show just the number
    }
    var stills = root.querySelector('#dpStillsRow');
    if (stills && !root.querySelector('.cv-head-stills')) {
      var h = document.createElement('div');
      h.className = 'dp-section-head cv-head-stills';
      h.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg> Movie Stills';
      stills.parentNode.insertBefore(h, stills);
    }
    var box = root.querySelector('.dp-facts');
    if (box) {
      var vis = box.querySelectorAll('.dp-fact:not(.cv-hide)').length;
      box.style.display = vis ? '' : 'none';
    }
  }

  function enhance() {
    var card = root.querySelector('.dp-hero-card');
    if (!card || card.getAttribute('data-cv')) return;
    card.setAttribute('data-cv', '1');

    var stage = card.querySelector('.mv-stage');
    var poster = card.querySelector('.mv-poster');
    var bg = card.querySelector('.dp-hero-bg img');
    var info = card.querySelector('.dp-hero-info');
    if (!stage || !poster || !info) return;

    /* 1 · poster slot becomes a 16:9 backdrop with a play button */
    if (bg && bg.getAttribute('src')) poster.src = bg.getAttribute('src');
    var watch = card.querySelector('.mv-watch');
    var trailer = card.querySelector('.dp-badge-trailer');
    var dl = card.querySelector('.mv-dl');
    var posterIn = card.querySelector('.mv-poster-in');
    if (posterIn) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cv-play';
      btn.setAttribute('aria-label', watch ? 'Watch online' : trailer ? 'Watch trailer' : 'Go to downloads');
      btn.innerHTML = I.play;
      btn.onclick = function () {
        if (watch) watch.click();
        else if (trailer) window.open(trailer.href, '_blank', 'noopener');
        else if (dl) dl.click();
      };
      posterIn.appendChild(btn);
      if (watch) {
        var tag = document.createElement('span');
        tag.className = 'cv-tag';
        tag.textContent = 'Watch online';
        posterIn.appendChild(tag);
      }
    }

    /* 2 · meta chips: year · runtime · genres */
    var title = info.querySelector('.dp-title');
    var ym = title && /\((\d{4})\)\s*$/.exec(title.textContent);
    if (title && ym) title.textContent = title.textContent.replace(/\s*\(\d{4}\)\s*$/, '');
    var runEl = info.querySelector('.dp-runviews');
    var rm = runEl && /(\d+)\s*min/.exec(runEl.textContent);
    var runtime = rm ? Math.floor(rm[1] / 60) + 'h ' + (rm[1] % 60) + 'm' : '';
    var meta = document.createElement('div');
    meta.className = 'cv-meta';
    var chips = '';
    if (ym) chips += '<span class="cv-chip">' + I.cal + ym[1] + '</span>';
    if (runtime) chips += '<span class="cv-chip">' + I.clock + runtime + '</span>';
    [].forEach.call(info.querySelectorAll('.dp-genres a'), function (a) {
      chips += '<span class="cv-chip plain">' + a.textContent + '</span>';
    });
    meta.innerHTML = chips;
    if (title) title.insertAdjacentElement('afterend', meta);

    /* 3 · action row: trailer · download · share */
    var actions = info.querySelector('.mv-actions');
    if (actions) {
      if (trailer) {
        var t = document.createElement('a');
        t.className = 'cv-act cv-trailer';
        t.href = trailer.href;
        t.target = '_blank';
        t.rel = 'noopener';
        t.innerHTML = I.play + 'Watch trailer';
        actions.insertBefore(t, actions.firstChild);
      }
      var sh = document.createElement('button');
      sh.type = 'button';
      sh.className = 'cv-share';
      sh.setAttribute('aria-label', 'Share');
      sh.innerHTML = I.share;
      sh.onclick = function () {
        var d = { title: document.title, url: location.href };
        if (navigator.share) navigator.share(d).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(d.url);
      };
      actions.appendChild(sh);
    }
  }

  new MutationObserver(function () {
    if (busy) return;
    busy = true;
    try { enhance(); tidy(); } catch (e) { /* never break the page */ }
    busy = false;
  }).observe(root, { childList: true, subtree: true });
  enhance();
  tidy();
})();
