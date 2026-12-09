/* Download flow restyle:
   1) "Select quality" cards (one per quality) replace the old Links tabs on the movie page
   2) the final "download page" lists every quality (480p / 720p / 1080p …) with
      Direct Download · Telegram · WhatsApp rows, the quality you tapped first.
   Uses the page's own globals (_currentMovie, _dlGroupsById, doDownload, finalizeDownload …). */
(function () {
  var root = document.getElementById('movieContent');
  if (!root) return;

  var KEYS = ['480', '720', '1080', '2160'];
  var TIER = { '480': 'SD', '720': 'HD', '1080': 'FHD', '2160': '4K' };
  var IC = {
    dd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 11l5 5 5-5M4 20h16"/></svg>',
    tg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.5 3.5L2.8 10.7c-.9.4-.9 1.1-.2 1.3l4.8 1.5 1.8 5.6c.2.6.4.8.8.8s.6-.2.8-.4l2.3-2.3 4.7 3.5c.9.5 1.5.2 1.7-.8l3-14.2c.3-1.2-.4-1.7-1.2-1.4zM8.6 13.2l9.6-6c.5-.3.9-.1.5.2l-7.8 7.1-.3 3.3z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.2-.7-2.7-1.1-4.4-3.8-4.5-4-.1-.2-1.1-1.4-1.1-2.7s.7-2 1-2.300c.2-.3.500-.3.700-.3h.5c.2 0 .4 0 .6.500l.8 2c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.6 1 1.3 1.7 2.3 2.2.3.2.5.1.7-.1l.7-.9c.2-.2.4-.2.6-.1l1.900.9c.2.1.4.2.5.3.1.2.1.8-.1 1.3z"/></svg>',
    go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    dl: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    drive: '<svg viewBox="0 0 24 24"><path d="M22 12H2M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1zM6 16h.01M10 16h.01"/></svg>'
  };
  function e(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ea(s) { return typeof escAttr === 'function' ? escAttr(s) : e(s); }
  function good(u) { return u && u !== '#' && !/\/wp\/download\//i.test(u); }
  function resOf(d) { return d.res || '720p'; }
  function keyOf(r) { var m = /(\d{3,4})/.exec(r || ''); return m ? m[1] : ''; }

  /* every quality a group can serve → [{k, res, direct:[{label,url}], tg, wp}] */
  function qualitiesOf(d) {
    var gres = resOf(d), gk = keyOf(gres);
    var ks = KEYS.filter(function (k) { return d['tg' + k] || d['wp' + k] || d['pd' + k]; });
    if (!ks.length) ks = [gk || '720'];
    return ks.map(function (k) {
      var own = k === gk;
      var direct = [];
      if (d['pd' + k]) direct.push({ label: 'Pixeldrain', url: d['pd' + k] });
      if (own || ks.length === 1) {
        [['Server 1', d.srv1], ['Server 2', d.srv2], ['Server 3', d.srv3], ['Main server', d.url]].forEach(function (x) {
          if (good(x[1]) && !direct.some(function (y) { return y.url === x[1]; })) direct.push({ label: x[0], url: x[1] });
        });
      }
      var tg = d['tg' + k] || (own || ks.length === 1 ? d.tgLink : '') || '';
      var wp = d['wp' + k] || (own || ks.length === 1 ? (d.wpLink || (d.botCode ? '/wp/download/' + d.botCode : '')) : '') || '';
      return { k: k, res: k + 'p', direct: direct, tg: tg, wp: wp };
    });
  }
  function firstUrl(d) {
    var q = qualitiesOf(d)[0];
    return (q.direct[0] && q.direct[0].url) || q.tg || q.wp || '#';
  }

  /* 1 · SELECT QUALITY cards ------------------------------------------------ */
  function buildCards() {
    var m = typeof _currentMovie !== 'undefined' ? _currentMovie : null;
    var wrap = document.getElementById('dpDlWrap');
    if (!m || !wrap || wrap.getAttribute('data-cvq') || !(m.downloads && m.downloads.length)) return;
    if (m.type === 'tv' || m.type === 'series') return;
    var html = '';
    m.downloads.forEach(function (d, i) {
      var gid = Object.keys(_dlGroupsById).find(function (k) { return _dlGroupsById[k] === d; });
      if (!gid) { gid = 'cq' + i; _dlGroupsById[gid] = d; }
      var res = resOf(d), k = keyOf(res), fhd = k === '1080' || k === '2160';
      var cpu = '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/></svg>';
      var codec = d.codec ? '<span class="dp-dl-chip ' + (/265|hevc/i.test(d.codec) ? 'hevc' : 'h264') + '">' + cpu + e(d.codec) + '</span>' : '';
      var size = d.size ? '<span class="dp-dl-size">' + e(d.size) + '</span>' + (codec ? '<span class="dp-dl-sep"></span>' : '') : '';
      html += '<div class="dp-dl-card" role="button" tabindex="0" onclick="doDownload(\'' + ea(firstUrl(d)) + '\',\'' + ea(res) + '\',\'' + ea(d.size || '') + '\',\'DL SERVER 1\',\'' + gid + '\')">' +
        '<div class="dp-dl-inner"><div class="dp-dl-qbox' + (fhd ? ' fhd' : '') + '"><div class="dp-dl-qtype">' + (TIER[k] || 'HD') + '</div><div class="dp-dl-qres">' + e(res) + '</div></div>' +
        '<div class="dp-dl-info"><div class="dp-dl-title-row"><span class="dp-dl-label">Download</span><span class="dp-dl-tag">' + e(d.quality || m.quality || 'WEB-DL') + '</span></div>' +
        '<div class="dp-dl-meta-row">' + size + codec + '</div></div></div>' +
        '<div class="dp-dl-btn">' + IC.dl + '</div></div>';
    });
    wrap.className = 'dp-dl-wrap';
    wrap.setAttribute('data-cvq', '1');
    wrap.innerHTML = '<div class="dp-dl-header"><div class="dp-dl-header-icon">' + IC.drive + '</div><div class="dp-dl-header-label">SELECT QUALITY</div><span class="dp-dl-info-btn" title="Pick a quality, then choose Direct, Telegram or WhatsApp on the next page">i</span></div><div class="dp-dl-list">' + html + '</div>';
  }

  /* 2 · final download page: every quality, three ways each ----------------- */
  var _origRender = window.renderGatewayDownloadPage;
  window.renderGatewayDownloadPage = function () {
    if (typeof _gatewayIsSubtitle !== 'undefined' && _gatewayIsSubtitle) return _origRender && _origRender();
    var el = document.getElementById('dlGateway'), m = _currentMovie;
    if (!el || !m || !(m.downloads && m.downloads.length)) return _origRender && _origRender();
    var picked = keyOf(_gatewayQuality);
    var secs = [];
    m.downloads.forEach(function (d) {
      qualitiesOf(d).forEach(function (q) {
        if (q.direct.length || q.tg || q.wp) secs.push({ q: q, d: d });
      });
    });
    var seen = {};
    secs = secs.filter(function (s) { return seen[s.q.k] ? false : (seen[s.q.k] = 1); });
    secs.sort(function (a, b) { return (a.q.k === picked ? -1 : 0) - (b.q.k === picked ? -1 : 0) || a.q.k - b.q.k; });

    function row(kind, title, sub, url) {
      return '<button class="cvq-row cvq-' + kind + '" type="button" onclick="finalizeDownload(\'' + ea(url) + '\')">' +
        '<span class="cvq-ico">' + IC[kind] + '</span><span class="cvq-mid"><b>' + e(title) + '</b><small>' + e(sub) + '</small></span><span class="cvq-go">' + IC.go + '</span></button>';
    }
    var body = secs.map(function (s) {
      var q = s.q, d = s.d, rows = '';
      q.direct.forEach(function (x) { rows += row('dd', 'Direct Download', x.label, x.url); });
      if (q.tg) rows += row('tg', 'Telegram', 'Get it inside Telegram', q.tg);
      if (q.wp) rows += row('wa', 'WhatsApp', 'Get it on WhatsApp', q.wp);
      var size = (q.k === keyOf(resOf(d)) && d.size) ? d.size : '';
      return '<section class="cvq-sec' + (q.k === picked ? ' on' : '') + '"><header><span class="cvq-res">' + e(q.res) + '</span>' +
        '<span class="cvq-sz">' + e([TIER[q.k], size, q.k === keyOf(resOf(d)) ? d.codec : ''].filter(Boolean).join(' · ')) + '</span></header>' + rows + '</section>';
    }).join('');

    el.innerHTML = '<div class="dlg-s3 cvq-page">' +
      '<button class="dlg-s3-home" onclick="closeDownloadGateway()"><svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg> BACK TO MOVIE</button>' +
      '<div class="cvq-head"><img src="' + ea(m.poster || '') + '" alt=""><div><div class="cvq-title">' + e(m.title || '') + '</div><div class="cvq-meta">' + e([m.year, m.genre].filter(Boolean).join(' · ')) + '</div></div></div>' +
      body +
      '<p class="cvq-note">Pick any quality, then any option: Direct, Telegram or WhatsApp.</p></div>';
  };

  /* 3 · SUBTITLES download box (Sinhala subtitle) ---------------------------- */
  function buildSubs() {
    var m = typeof _currentMovie !== 'undefined' ? _currentMovie : null;
    if (!m || document.getElementById('dpSubWrap')) return;
    if (m.type === 'tv' || m.type === 'series') return;
    var url = m.dlSubUrl || m.subUrl;
    if (!url) return;
    var anchor = document.getElementById('dpDlWrap') || document.getElementById('dpSimHead') || document.getElementById('dpCommentsHead');
    if (!anchor) return;
    var by = String(m.subBy || 'Movie Mania LK').toUpperCase();
    var box = document.createElement('div');
    box.className = 'dp-dl-wrap dp-sub-wrap';
    box.id = 'dpSubWrap';
    box.innerHTML =
      '<div class="dp-dl-header"><div class="dp-dl-header-icon"><svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 11h4M13 11h5M6 15h7M16 15h2"/></svg></div><div class="dp-dl-header-label">SUBTITLES</div></div>' +
      '<div class="dp-dl-card dp-sub-card" role="button" tabindex="0" onclick="doDownload(\'' + ea(url) + '\',null,null,null,null,true)">' +
      '<div class="dp-dl-inner"><div class="dp-sub-qbox"><svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg></div>' +
      '<div class="dp-dl-info"><div class="dp-sub-label">Sinhala Subtitle</div><div class="dp-sub-by">BY ' + e(by) + '</div></div></div>' +
      '<div class="dp-dl-btn dp-sub-btn">' + IC.dl + '</div></div>';
    if (anchor.id === 'dpDlWrap') anchor.insertAdjacentElement('afterend', box);
    else anchor.parentNode.insertBefore(box, anchor);
  }
  var _origGoSub = window.dpGoSub;
  window.dpGoSub = function () {
    if (document.getElementById('dpSubWrap') && typeof dpScrollTo === 'function') return dpScrollTo('dpSubWrap');
    return _origGoSub && _origGoSub();
  };

  var busy = false;
  new MutationObserver(function () {
    if (busy) return;
    busy = true;
    try { buildCards(); buildSubs(); } catch (err) { /* keep the page working */ }
    busy = false;
  }).observe(root, { childList: true, subtree: true });
  try { buildCards(); buildSubs(); } catch (err) {}
})();
