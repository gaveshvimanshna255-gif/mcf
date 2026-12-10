/* Download click flow (CineVibes-style):
   1) Loading   – orbit logo + progress bar with %
   2) Ready     – "Ready to Download!" + big "Go to Download page" button
   3) Download  – file card (name + size) + gradient server buttons (Direct / Telegram / WhatsApp) + notice
   Works on movie.html and tv.html. Replaces renderGatewayLoading / renderGatewayDetailsPage /
   renderGatewayDownloadPage and uses the page's own globals (_currentMovie, _gatewayServers,
   _gatewayQuality, _gatewaySize, _gatewayIsSubtitle, finalizeDownload, closeDownloadGateway). */
(function () {
  if (!document.getElementById('dlGateway')) return;

  function e(s) {
    return typeof esc === 'function' ? esc(s)
      : String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function ea(s) { return typeof escAttr === 'function' ? escAttr(s) : e(s); }


  /* page state – bare identifiers, because some pages declare these with `let` (not on window) */
  function curMovie() {
    try { if (typeof _currentMovie !== 'undefined' && _currentMovie) return _currentMovie; } catch (_) {}
    try { if (typeof currentDetailKey !== 'undefined' && currentDetailKey && typeof MOVIE_MAP !== 'undefined' && MOVIE_MAP[currentDetailKey]) return MOVIE_MAP[currentDetailKey]; } catch (_) {}
    return {};
  }
  function gw() {
    return {
      servers: (typeof _gatewayServers !== 'undefined' && _gatewayServers) || [],
      quality: (typeof _gatewayQuality !== 'undefined' && _gatewayQuality) || 'HD',
      size: (typeof _gatewaySize !== 'undefined' && _gatewaySize) || '',
      sub: typeof _gatewayIsSubtitle !== 'undefined' && !!_gatewayIsSubtitle
    };
  }
  function stopTimer() {
    try { if (typeof _gatewayTimer !== 'undefined' && _gatewayTimer) clearInterval(_gatewayTimer); } catch (_) {}
  }

  var WA_CHANNEL = 'https://whatsapp.com/channel/0029Vb6dIi242DccwGQfTr2R';
  var TG_CHANNEL = 'https://t.me/m_mania_lk';

  var BRAND = '<span class="dlx-brand"><i>M</i><b>MOVIE MANIA <em>LK</em></b></span>';

  var IC = {
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><polygon points="10 12 15 15 10 18 10 12"/></svg>',
    dd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 11l5 5 5-5M4 20h16"/></svg>',
    tg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.6 1 1.3 1.7 2.3 2.2.3.2.5.1.7-.1l.7-.9c.2-.2.4-.2.6-.1l1.9.9c.2.1.4.2.5.3.1.2.1.8-.1 1.3z"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>'
  };

  /* ---------- 1 · LOADING (orbit + progress bar) ---------- */
  window.renderGatewayLoading = function () {
    var el = document.getElementById('dlGateway');
    stopTimer();
    el.innerHTML =
      '<div class="dlg-s1 dlx-s1"><section class="dl1-group">' +
        '<div class="dl1-orbit" aria-hidden="true"><span class="dl1-track"></span><span class="dl1-arc"></span><span class="dl1-arc2"></span><span class="dl1-glow"></span><span class="dlx-ring-brand">' + BRAND + '</span></div>' +
        '<p class="dlx-loading">L O A D I N G</p>' +
        '<div class="dlx-bar"><i id="dlxFill"></i></div>' +
        '<div class="dlx-bar-row"><span>MOVIEMANIA CLOUD</span><b id="dlxPct">0%</b></div>' +
        '<div class="dl1-ads mm-ad-slot" data-ad-slot>' +
          '<a href="#" data-pwa-banner role="button" aria-label="Install the MovieMania LK app" class="dl1-pwa mm-ad-slide mm-ad-pwa"><img src="/ads/moviemania-campaign-mobile.gif" alt="MovieMania LK app" decoding="async"></a>' +
          '<a href="https://whatsapp.com/channel/0029Vb6dIi242DccwGQfTr2R" target="_blank" rel="noopener" data-wa-banner aria-label="Join the MovieMania LK WhatsApp channel" class="dl1-pwa mm-ad-slide mm-ad-wa"><img src="/ads/wp/moviemania-whatsapp-mobile.gif" alt="MovieMania LK WhatsApp Channel" decoding="async"></a>' +
        '</div>' +
      '</section><div class="dl1-bottom">MOVIEMANIALK.COM</div></div>';

    var pct = 0, TOTAL = 3200, STEP = 80, t0 = Date.now();
    var tm = setInterval(function () {
      pct = Math.min(100, Math.round(((Date.now() - t0) / TOTAL) * 100));
      var f = document.getElementById('dlxFill'), p = document.getElementById('dlxPct');
      if (f) f.style.width = pct + '%';
      if (p) p.textContent = pct + '%';
      if (pct >= 100) {
        clearInterval(tm);
        setTimeout(function () {
          var g = document.getElementById('dlGateway');
          if (g && g.style.display !== 'none') window.renderGatewayDetailsPage();
        }, 350);
      }
    }, STEP);
    _gatewayTimer = tm;   // same variable the page's closeDownloadGateway() clears
  };

  /* ---------- 2 · READY ---------- */
  window.renderGatewayDetailsPage = function () {
    var el = document.getElementById('dlGateway');
    el.innerHTML =
      '<div class="dlx-ready">' +
        '<div class="dlx-logo">' + BRAND + '</div>' +
        '<h2>Ready to Download!</h2>' +
        '<button class="dlx-go" type="button" onclick="renderGatewayDownloadPage()">Go to Download page</button>' +
        '<button class="dlx-back-link" type="button" onclick="closeDownloadGateway()">Back to movie</button>' +
      '</div>';
    el.scrollTop = 0;
  };

  /* ---------- 3 · DOWNLOAD PAGE ---------- */
  function serverInfo(s) {
    var label = String(s.label || '');
    if (s.isTelegram) return { kind: 'tg', badge: 'TELEGRAM' };
    if (s.isWhatsApp) return { kind: 'wa', badge: 'WHATSAPP' };
    var n = /(\d+)/.exec(label);
    if (n) return { kind: 'dd', badge: 'DIRECT [SERVER ' + n[1] + ']' };
    return { kind: 'dd', badge: label ? label.toUpperCase() : 'DIRECT' };
  }

  window.renderGatewayDownloadPage = function () {
    var el = document.getElementById('dlGateway');
    var m = curMovie(), G = gw();
    var isSub = G.sub;
    var q = String(G.quality).replace(/\s+/g, '');
    var size = String(G.size).trim();
    var yr = m.year ? ' (' + m.year + ')' : '';
    var filename = isSub
      ? (m.title || 'Subtitle') + yr + ' Sinhala [MovieManiaLK].srt'
      : (m.title || 'Movie') + yr + ' [' + q + '] [MovieManiaLK].mkv';
    var tag = isSub ? 'SRT' : (m.quality || 'WEB-DL');
    var what = isSub ? 'Download Sinhala Subtitle' : 'Download ' + q + (size ? ' (' + size + ')' : '');

    var btns = G.servers.map(function (s) {
      var info = serverInfo(s);
      return '<button type="button" class="dlx-btn dlx-' + info.kind + '" onclick="finalizeDownload(\'' + ea(s.url) + '\')">' +
        '<span class="dlx-btn-ico">' + IC[info.kind] + '</span>' +
        '<span class="dlx-btn-mid"><b>' + e(what) + '</b><small>' + e(tag) + '</small></span>' +
        '<span class="dlx-btn-badge">' + e(info.badge) + '</span></button>';
    }).join('');

    el.innerHTML =
      '<div class="dlx-page">' +
        '<button class="dlx-back" type="button" onclick="closeDownloadGateway()">' + IC.back + '<span>BACK TO MOVIE</span></button>' +
        '<div class="dlx-file"><div class="dlx-file-ico">' + IC.file + '</div>' +
          '<div class="dlx-file-name">' + e(filename) + '</div>' +
          (size && !isSub ? '<span class="dlx-file-size">' + e(size) + '</span>' : '') +
        '</div>' +
        '<div class="dlx-btns">' + (btns || '<p class="dlx-empty">No download servers available right now.</p>') + '</div>' +
        '<div class="dlx-note"><div class="dlx-note-ico">' + IC.warn + '</div>' +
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
            '<span class="dlx-jgo">JOIN ' + IC.arrow + '</span></a>' +
          '<a class="dlx-jbtn dlx-jtg" href="' + TG_CHANNEL + '" target="_blank" rel="noopener">' +
            '<span class="dlx-jico">' + IC.tg + '</span>' +
            '<span class="dlx-jtxt"><b>Join Telegram Channel</b><small>Fast updates &amp; direct links</small></span>' +
            '<span class="dlx-jgo">JOIN ' + IC.arrow + '</span></a>' +
        '</div>' +
      '</div>';
    el.scrollTop = 0;
  };

  /* ---------- Direct download (no /links/ "Continue" page) ---------- */
  function goDirect(url) {
    if (!url) return;
    try { if (typeof fireAdNetwork === 'function') fireAdNetwork(); } catch (_) {}
    window.location.href = url;
  }
  window.showLinkInterstitial = function (url) { goDirect(url); };

  /* The download buttons call doDownload(), which logs the click and then used to jump straight to the
     /links/ page. Keep the logging, but open the Loading → Ready → Download page flow instead. */
  var origDoDownload = window.doDownload;
  if (typeof origDoDownload === 'function' && typeof window.openDownloadGateway === 'function') {
    window.doDownload = function (url, quality, size, server, gid, isSub) {
      var keep = window.showLinkInterstitial;
      window.showLinkInterstitial = function () {};            // swallow the redirect, keep the counters/logging
      try { origDoDownload.apply(this, arguments); } catch (_) {}
      window.showLinkInterstitial = keep;
      window.openDownloadGateway(url, quality, size, server, gid, isSub);
    };
  }
  window.finalizeDownload = function (url) {
    var target = url || (typeof _gatewayUrl !== 'undefined' ? _gatewayUrl : '');
    goDirect(target);
  };
})();
