/* Episode details page – download flow (same as the movie page):
   1) "SELECT QUALITY" cards (one per quality: 480p / 720p / 1080p …) + Sinhala subtitle card
   2) tap a card  → Loading (progress %) → "Ready to Download!" → "Go to Download page"   (dl-flow.js)
   3) final page  → every quality, each with Direct Download · Telegram · WhatsApp rows (picked quality first)
   Used by tv.html (buildEpPage calls window.epDlBox). Load AFTER dl-flow.js. */
(function () {
  var KEYS = ['480', '720', '1080', '2160'];
  var TIER = { '480': 'SD', '720': 'HD', '1080': 'FHD', '2160': '4K', hd: 'HD' };

  var IC = {
    dd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 11l5 5 5-5M4 20h16"/></svg>',
    tg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.5 3.5L2.8 10.7c-.9.4-.9 1.1-.2 1.3l4.8 1.5 1.8 5.6c.2.6.4.8.8.8s.6-.2.8-.4l2.3-2.3 4.7 3.5c.9.5 1.5.2 1.7-.8l3-14.2c.3-1.2-.4-1.7-1.2-1.4zM8.6 13.2l9.6-6c.5-.3.9-.1.5.2l-7.8 7.1-.3 3.3z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.6 1 1.3 1.7 2.3 2.2.3.2.5.1.7-.1l.7-.9c.2-.2.4-.2.6-.1l1.9.9c.2.1.4.2.5.3.1.2.1.8-.1 1.3z"/></svg>',
    go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    dl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    sub: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>'
  };

  function e(s) {
    return typeof esc === 'function' ? esc(s)
      : String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function ea(s) { return typeof escAttr === 'function' ? escAttr(s) : e(s); }
  function good(u) { u = String(u == null ? '' : u).trim(); return !!u && u !== '#'; }
  function keyOf(r) { var m = /(\d{3,4})/.exec(r || ''); return m ? m[1] : ''; }

  /* context per episode (title, still, code …) so the final page can show it */
  var CTX = {};

  /* every quality an episode can serve → [{k, res, direct:[{label,url}], tg, wp, size}] */
  function qualitiesOf(ep) {
    ep = ep || {};
    var seen = {}, qs = [];
    KEYS.forEach(function (k) {
      var direct = [];
      if (good(ep['pd' + k])) { direct.push({ label: 'Pixeldrain', url: ep['pd' + k] }); seen[ep['pd' + k]] = 1; }
      var tg = good(ep['tg' + k]) ? ep['tg' + k] : '';
      var wp = good(ep['wp' + k]) ? ep['wp' + k] : '';
      if (direct.length || tg || wp) qs.push({ k: k, res: k + 'p', direct: direct, tg: tg, wp: wp, size: ep['sz' + k] || '' });
    });

    /* links that are not tied to a quality (srv1-3, dlUrl, tgLink, wpLink / botCode) */
    var gd = [];
    [['Server 1', ep.srv1], ['Server 2', ep.srv2], ['Server 3', ep.srv3], ['Main server', ep.dlUrl]].forEach(function (x) {
      if (!good(x[1]) || seen[x[1]]) return;
      seen[x[1]] = 1;
      gd.push({ label: /pixeldrain/i.test(x[1]) ? 'Pixeldrain' : x[0], url: x[1] });
    });
    var gtg = (!qs.some(function (q) { return q.tg; }) && good(ep.tgLink)) ? ep.tgLink : '';
    var gwp = '';
    if (!qs.some(function (q) { return q.wp; })) {
      if (good(ep.wpLink)) gwp = ep.wpLink;
      else if (ep.botCode) gwp = '/wp/download/' + ep.botCode;
    }
    if (gd.length || gtg || gwp) {
      if (qs.length === 1) {
        var q0 = qs[0];
        q0.direct = q0.direct.concat(gd);
        if (!q0.tg) q0.tg = gtg;
        if (!q0.wp) q0.wp = gwp;
        if (!q0.size) q0.size = ep.size || '';
      } else {
        qs.push({ k: 'hd', res: 'HD', direct: gd, tg: gtg, wp: gwp, size: ep.size || '' });
      }
    }
    return qs;
  }
  function firstUrl(q) { return (q.direct[0] && q.direct[0].url) || q.tg || q.wp || '#'; }
  function epOf(gid) {
    try { if (typeof _dlGroupsById !== 'undefined' && _dlGroupsById[gid]) return _dlGroupsById[gid]; } catch (_) {}
    return null;
  }
  function tick(k) { try { if (typeof bumpCount === 'function' && k) bumpCount(k.movieId, k.field); } catch (_) {} }

  /* ---------- 1 · SELECT QUALITY box (used by buildEpPage) ---------- */
  window.epDlBox = function (o) {
    o = o || {};
    var ep = o.ep, gid = o.gid;
    if (!ep || !gid) return '';
    var qs = qualitiesOf(ep);
    var subUrl = good(o.subUrl) ? o.subUrl : '';
    if (!qs.length && !subUrl) return '';

    CTX[gid] = { movieId: o.movieId, title: o.title || '', code: o.code || '', epTitle: o.epTitle || '', img: o.img || '', year: o.year || '', quality: o.quality || '' };

    var cards = qs.map(function (q) {
      var fhd = q.k === '1080' || q.k === '2160';
      var ways = '';
      if (q.direct.length) ways += '<i class="epq-w epq-w-dd" title="Direct">' + IC.dd + '</i>';
      if (q.tg) ways += '<i class="epq-w epq-w-tg" title="Telegram">' + IC.tg + '</i>';
      if (q.wp) ways += '<i class="epq-w epq-w-wa" title="WhatsApp">' + IC.wa + '</i>';
      return '<div class="epq-card" role="button" tabindex="0" onclick="epDlPick(\'' + ea(gid) + '\',\'' + ea(q.k) + '\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click()}">' +
        '<div class="epq-qbox' + (fhd ? ' fhd' : '') + '"><span class="epq-qtype">' + e(TIER[q.k] || 'HD') + '</span><span class="epq-qres">' + e(q.res) + '</span></div>' +
        '<div class="epq-info"><div class="epq-row1"><b>Download</b><span class="epq-tag">' + e(o.quality || 'WEB-DL') + '</span></div>' +
        '<div class="epq-row2">' + (q.size ? '<span class="epq-size">' + e(q.size) + '</span>' : '') + ways + '</div></div>' +
        '<span class="epq-btn">' + IC.dl + '</span></div>';
    }).join('');

    var box = '';
    if (qs.length) {
      box += '<div class="epq-box"><div class="epq-head"><span class="epq-head-ico">' + IC.dl + '</span><span class="epq-head-t">SELECT QUALITY</span></div>' +
        '<div class="epq-list">' + cards + '</div>' +
        '<p class="epq-hint">Pick a quality, then choose Direct, Telegram or WhatsApp on the next page.</p></div>';
    }
    if (subUrl) {
      box += '<div class="epq-box epq-subbox"><div class="epq-head"><span class="epq-head-ico">' + IC.sub + '</span><span class="epq-head-t">SUBTITLES</span></div>' +
        '<div class="epq-card epq-sub" role="button" tabindex="0" onclick="epDlSub(\'' + ea(gid) + '\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click()}">' +
        '<div class="epq-qbox epq-subq">' + IC.sub + '</div>' +
        '<div class="epq-info"><div class="epq-row1"><b>Sinhala Subtitle</b></div><div class="epq-row2"><span class="epq-size">BY ' + e(String(o.subBy || 'Movie Mania LK').toUpperCase()) + '</span></div></div>' +
        '<span class="epq-btn">' + IC.dl + '</span></div></div>';
      CTX[gid].subUrl = subUrl;
    }
    return box;
  };

  window.epDlPick = function (gid, k) {
    var ep = epOf(gid), c = CTX[gid] || {};
    if (!ep) return;
    var q = qualitiesOf(ep).filter(function (x) { return x.k === k; })[0];
    if (!q) return;
    tick({ movieId: c.movieId, field: 'downloads' });
    doDownload(firstUrl(q), q.res, q.size || '', 'DL SERVER 1', gid);
  };
  window.epDlSub = function (gid) {
    var c = CTX[gid] || {};
    if (!c.subUrl) return;
    tick({ movieId: c.movieId, field: 'subDownloads' });
    doDownload(c.subUrl, null, null, null, null, true);
  };

  /* remember which episode / quality opened the gateway */
  var _origOpen = window.openDownloadGateway;
  if (typeof _origOpen === 'function') {
    window.openDownloadGateway = function (url, q, s, srv, gid, isSub) {
      window._epDlGid = (!isSub && gid && String(gid).indexOf('ep_') === 0) ? gid : '';
      window._epDlQ = q || '';
      return _origOpen.apply(this, arguments);
    };
  }

  /* ---------- 3 · FINAL PAGE: same look as the movie download page (dl-flow.js) ---------- */
  var WA_CHANNEL = 'https://whatsapp.com/channel/0029Vb6dIi242DccwGQfTr2R';
  var TG_CHANNEL = 'https://t.me/m_mania_lk';
  var XI = {
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><polygon points="10 12 15 15 10 18 10 12"/></svg>',
    tg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>'
  };
  function badgeOf(x) {
    var n = /(\d+)/.exec(x.label || '');
    if (/^server/i.test(x.label || '') && n) return 'DIRECT [SERVER ' + n[1] + ']';
    return String(x.label || 'DIRECT').toUpperCase();
  }

  var _origRender = window.renderGatewayDownloadPage;
  window.renderGatewayDownloadPage = function () {
    var gid = window._epDlGid, ep = gid && epOf(gid), el = document.getElementById('dlGateway');
    var isSub = false;
    try { isSub = typeof _gatewayIsSubtitle !== 'undefined' && !!_gatewayIsSubtitle; } catch (_) {}
    if (!el || !ep || isSub) return _origRender && _origRender.apply(this, arguments);

    var c = CTX[gid] || {};
    var qs = qualitiesOf(ep).filter(function (q) { return q.direct.length || q.tg || q.wp; });
    if (!qs.length) return _origRender && _origRender.apply(this, arguments);
    var picked = keyOf(window._epDlQ);
    var q = qs.filter(function (x) { return x.k === picked; })[0] || qs[0];

    var items = [];
    q.direct.forEach(function (x) { items.push({ kind: 'dd', url: x.url, badge: badgeOf(x) }); });
    if (q.tg) items.push({ kind: 'tg', url: q.tg, badge: 'TELEGRAM' });
    if (q.wp) items.push({ kind: 'wa', url: q.wp, badge: 'WHATSAPP' });

    var size = String(q.size || '').trim();
    var what = 'Download ' + q.res + (size ? ' (' + size + ')' : '');
    var tag = c.quality || 'WEB-DL';
    var code = String(c.code || '').replace(/\s+/g, '');
    var filename = [c.title, code].filter(Boolean).join(' ') + ' [' + q.res + '] [MovieManiaLK].mkv';

    var btns = items.map(function (it) {
      return '<button type="button" class="dlx-btn dlx-' + it.kind + '" onclick="finalizeDownload(\'' + ea(it.url) + '\',this)">' +
        '<span class="dlx-btn-ico">' + (it.kind === 'tg' ? XI.tg : IC[it.kind]) + '</span>' +
        '<span class="dlx-btn-mid"><b>' + e(what) + '</b><small>' + e(tag) + '</small></span>' +
        '<span class="dlx-btn-badge">' + e(it.badge) + '</span></button>';
    }).join('');

    el.innerHTML =
      '<div class="dlx-page">' +
        '<button class="dlx-back" type="button" onclick="closeDownloadGateway()">' + XI.back + '<span>BACK TO SERIES</span></button>' +
        '<div class="dlx-file"><div class="dlx-file-ico">' + XI.file + '</div>' +
          '<div class="dlx-file-name">' + e(filename) + '</div>' +
          (size ? '<span class="dlx-file-size">' + e(size) + '</span>' : '') +
        '</div>' +
        '<div class="dlx-btns">' + (btns || '<p class="dlx-empty">No download servers available right now.</p>') + '</div>' +
        '<div class="dlx-note"><div class="dlx-note-ico">' + XI.warn + '</div>' +
          '<p>මෙම වීඩියෝ පිටපත් සඳහා සිංහල උපසිරැසි ඇතුළත් කර නොමැත.</p>' +
          '<p>ඔබ බාගත කරගත් "<b>.SRT</b>" උපසිරැසි ගොනුව VLC Player හෝ MX Player වෙත ඇතුළත් කර, සිංහල උපසිරැසි සමඟ චිත්‍රපටය හෝ කතාංගය රසවිඳින්න.</p>' +
        '</div>' +
        '<div class="dlx-join">' +
          '<span class="dlx-join-live"><i></i>LIVE UPDATES</span>' +
          '<h3>UPDATES ලබා ගැනීමට එකතු වෙන්න</h3>' +
          '<p>Moviemanialk WhatsApp Channel එක හා Telegram Channel එක සමග එකතුවෙන්න.</p>' +
          '<a class="dlx-jbtn dlx-jwa" href="' + WA_CHANNEL + '" target="_blank" rel="noopener">' +
            '<span class="dlx-jico">' + IC.wa + '</span>' +
            '<span class="dlx-jtxt"><b>Join WhatsApp Channel</b><small>New movies &amp; TV series alerts</small></span>' +
            '<span class="dlx-jgo">JOIN ' + XI.arrow + '</span></a>' +
          '<a class="dlx-jbtn dlx-jtg" href="' + TG_CHANNEL + '" target="_blank" rel="noopener">' +
            '<span class="dlx-jico">' + XI.tg + '</span>' +
            '<span class="dlx-jtxt"><b>Join Telegram Channel</b><small>Fast updates &amp; direct links</small></span>' +
            '<span class="dlx-jgo">JOIN ' + XI.arrow + '</span></a>' +
        '</div>' +
      '</div>';
    el.scrollTop = 0;
  };
})();
