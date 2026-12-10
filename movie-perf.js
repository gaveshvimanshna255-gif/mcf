/* Image loading hints for the movie details page. Adds loading/decoding/fetchpriority attributes
   to images the page renders later. Touches no layout, no markup, no data. */
(function () {
  var root = document.getElementById('movieContent');
  if (!root) return;
  var timer = 0;

  function tune() {
    timer = 0;
    // below-the-fold images: lazy + async decode
    var below = root.querySelectorAll('.dp-cast-avatar, .dp-still-item, .dp-sim-card img, .col-timeline-poster-wrap img, .dp-ep-thumb img');
    for (var i = 0; i < below.length; i++) {
      var im = below[i];
      if (im.getAttribute('data-perf')) continue;
      im.setAttribute('data-perf', '1');
      im.loading = 'lazy';
      im.decoding = 'async';
    }
    // hero image: load first, decode async
    var hero = root.querySelector('.mv-poster');
    if (hero && !hero.getAttribute('data-perf')) {
      hero.setAttribute('data-perf', '1');
      hero.decoding = 'async';
      hero.setAttribute('fetchpriority', 'high');
    }
    // the hidden desktop backdrop is not shown on this layout – don't spend bandwidth on it twice
    var bg = root.querySelector('.dp-hero-bg img');
    if (bg && !bg.getAttribute('data-perf')) {
      bg.setAttribute('data-perf', '1');
      bg.decoding = 'async';
    }
  }

  new MutationObserver(function () {
    if (!timer) timer = setTimeout(tune, 80);
  }).observe(root, { childList: true, subtree: true });
  tune();
})();
