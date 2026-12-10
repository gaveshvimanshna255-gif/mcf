/* ══════════════════════════════════════════════════════════════════════════
   MovieMania LK — Request Bot v2 (floating chat widget)
   - Red robot button on the RIGHT side; click → chat popup
   - Bot ONLY takes: 🎬 Movie / TV requests  and  ✨ Feature requests
   - v2: new "robot typing" indicator + typewriter replies (tap to skip),
         bot avatar, read ticks, progress bar, rich cards, "already on site"
         check, "already requested" check, receipt card, 📋 My Requests,
         smart replies for free text.
   Self-contained (injects its own CSS + DOM). Add to any page with:
       <script src="/req-bot.js?v=2" defer></script>
   Talks to: GET /api/tmdb (?q= / ?path=)  GET /api/movies?q=  GET /api/cast  GET|POST /api/requests
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__mmReqBot) return;
  window.__mmReqBot = true;

  var HDR = { 'Content-Type': 'application/json', 'X-Frontend-Access': 'true', 'X-Verified': 'true' };
  var TMDB_IMG = 'https://image.tmdb.org/t/p/';

  /* ── CSS ─────────────────────────────────────────────────────────────── */
  var css = '' +
    '#rbFab{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));width:56px;height:56px;border-radius:50%;border:0;background:#e8262a;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:9998;box-shadow:0 6px 20px rgba(232,38,42,.45),0 2px 6px rgba(0,0,0,.5);transition:transform .15s ease;-webkit-tap-highlight-color:transparent}' +
    '#rbFab:hover{transform:scale(1.07)}#rbFab:active{transform:scale(.95)}' +
    '#rbFab svg{width:30px;height:30px}' +
    '#rbFab::after{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid #e8262a;animation:rbPulse 2.4s ease-out infinite;pointer-events:none}' +
    '#rbFab.open::after{display:none}' +
    '@keyframes rbPulse{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.6);opacity:0}}' +
    '#rbPanel{position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom,0px));width:350px;max-width:calc(100vw - 20px);height:min(560px,calc(100vh - 110px));background:#141110;color:#f2ece2;border:1px solid rgba(255,255,255,.08);border-radius:18px;display:flex;flex-direction:column;overflow:hidden;z-index:9999;box-shadow:0 18px 50px rgba(0,0,0,.65);font-family:"Nunito",system-ui,-apple-system,Segoe UI,Roboto,sans-serif;opacity:0;transform:translateY(14px) scale(.97);pointer-events:none;transition:opacity .18s ease,transform .18s ease;transform-origin:bottom right}' +
    '#rbPanel.open{opacity:1;transform:none;pointer-events:auto}' +
    '.rb-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:linear-gradient(135deg,#e8262a,#b81418);flex-shrink:0}' +
    '.rb-av{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.18);display:flex;align-items:center;justify-content:center;flex-shrink:0}' +
    '.rb-av svg{width:24px;height:24px;color:#fff}' +
    '.rb-ht{flex:1;min-width:0}.rb-name{font-weight:800;font-size:14.5px;line-height:1.2}' +
    '.rb-sub{font-size:11px;opacity:.9;display:flex;align-items:center;gap:5px}' +
    '.rb-dot{width:7px;height:7px;border-radius:50%;background:#4ade80;display:inline-block}' +
    '.rb-x{background:rgba(255,255,255,.15);border:0;color:#fff;width:30px;height:30px;border-radius:50%;font-size:18px;line-height:1;cursor:pointer}' +
    '.rb-x:hover{background:rgba(255,255,255,.28)}' +
    '.rb-prog{height:3px;background:rgba(255,255,255,.07);flex-shrink:0}' +
    '.rb-prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,#e8262a,#ff7a59);transition:width .45s ease}' +
    '#rbMsgs{flex:1;overflow-y:auto;padding:14px 12px 6px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}' +
    '#rbMsgs::-webkit-scrollbar{width:5px}#rbMsgs::-webkit-scrollbar-thumb{background:rgba(255,255,255,.12);border-radius:5px}' +
    '.rb-row{display:flex;align-items:flex-end;gap:7px;animation:rbIn .2s ease}' +
    '.rb-row.me{justify-content:flex-end}' +
    '@keyframes rbIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
    '.rb-av-s{width:26px;height:26px;border-radius:50%;background:#e8262a;color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0}' +
    '.rb-av-s svg{width:16px;height:16px}.rb-av-s.ghost{visibility:hidden}' +
    '.rb-m{max-width:calc(100% - 40px);padding:9px 12px;border-radius:14px;font-size:13.5px;line-height:1.5;word-wrap:break-word;overflow-wrap:anywhere;white-space:pre-wrap}' +
    '.rb-m.bot{background:#241f1c;border:1px solid rgba(255,255,255,.06);border-bottom-left-radius:4px;cursor:default}' +
    '.rb-m.me{background:#e8262a;color:#fff;border-bottom-right-radius:4px;max-width:84%}' +
    '.rb-time{font-size:9.5px;opacity:.55;margin-top:3px;text-align:right;white-space:normal}' +
    '.rb-tick{margin-left:4px;letter-spacing:-2px}.rb-tick.seen{color:#7fd6ff;opacity:1}' +
    '.rb-cur{display:inline-block;width:2px;height:1em;background:#e8262a;margin-left:1px;vertical-align:-2px;animation:rbBlink .7s steps(1) infinite}' +
    '@keyframes rbBlink{50%{opacity:0}}' +
    /* new typing indicator: blinking robot eyes + equalizer wave */
    '.rb-tp{display:flex;align-items:center;gap:9px;padding:8px 12px}' +
    '.rb-eq{display:flex;align-items:center;gap:3px;height:16px}' +
    '.rb-eq i{width:3px;height:5px;border-radius:2px;background:#e8262a;animation:rbEq 1s ease-in-out infinite}' +
    '.rb-eq i:nth-child(2){animation-delay:.12s}.rb-eq i:nth-child(3){animation-delay:.24s}.rb-eq i:nth-child(4){animation-delay:.36s}.rb-eq i:nth-child(5){animation-delay:.48s}' +
    '@keyframes rbEq{0%,100%{height:4px;opacity:.5}50%{height:16px;opacity:1}}' +
    '.rb-tl{font-size:11px;color:#9a928a;font-style:italic}' +
    '.rb-av-s.think svg circle[r="1.2"]{transform-box:fill-box;transform-origin:center;animation:rbEye 1.6s infinite}' +
    '@keyframes rbEye{0%,42%,50%,100%{transform:scaleY(1)}46%{transform:scaleY(.1)}}' +
    '.rb-chips{display:flex;flex-wrap:wrap;gap:7px;padding:2px 12px 8px;flex-shrink:0;max-height:120px;overflow-y:auto}' +
    '.rb-chip{background:transparent;color:#f2ece2;border:1px solid rgba(232,38,42,.6);border-radius:18px;padding:7px 13px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit}' +
    '.rb-chip:hover{background:rgba(232,38,42,.18)}' +
    '.rb-picks{display:flex;flex-direction:column;gap:7px;flex:1;min-width:0}' +
    '.rb-pick{display:flex;align-items:center;gap:10px;background:#241f1c;border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:7px;cursor:pointer;text-align:left;color:inherit;font-family:inherit;width:100%}' +
    '.rb-pick:hover{border-color:#e8262a;background:#2c2623}' +
    '.rb-pick img,.rb-ph{width:38px;height:56px;border-radius:6px;object-fit:cover;flex-shrink:0;background:#3a322d;display:flex;align-items:center;justify-content:center;font-size:16px}' +
    '.rb-pt{font-size:13px;font-weight:800;line-height:1.25}.rb-ps{font-size:11px;opacity:.6;margin-top:2px}' +
    '.rb-card{display:flex;gap:10px;background:#1c1816;border:1px solid rgba(255,255,255,.09);border-left:3px solid #e8262a;border-radius:12px;padding:9px;flex:1;min-width:0;animation:rbIn .25s ease}' +
    '.rb-card.ok{border-left-color:#22c55e}' +
    '.rb-card img,.rb-card .rb-ph{width:46px;height:68px}' +
    '.rb-ci{min-width:0;flex:1}.rb-ct{font-size:13.5px;font-weight:800;line-height:1.25;word-break:break-word}' +
    '.rb-cs{font-size:11px;opacity:.65;margin:2px 0 5px}' +
    '.rb-badge{display:inline-block;font-size:10px;font-weight:800;padding:2px 8px;border-radius:10px;background:rgba(232,38,42,.18);color:#ff7a7d}' +
    '.rb-badge.ok{background:rgba(34,197,94,.18);color:#4ade80}.rb-badge.wait{background:rgba(250,204,21,.16);color:#facc15}' +
    '.rb-cm{font-size:10px;opacity:.5;margin-top:5px}' +
    '.rb-in{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(255,255,255,.07);flex-shrink:0;background:#141110}' +
    '#rbText{flex:1;min-width:0;background:#241f1c;border:1px solid rgba(255,255,255,.1);border-radius:20px;color:#f2ece2;padding:10px 14px;font-size:16px;font-family:inherit;outline:none}' +
    '#rbText:focus{border-color:#e8262a}#rbText::placeholder{color:#8d857d}' +
    '#rbSend{width:40px;height:40px;border-radius:50%;border:0;background:#e8262a;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0}' +
    '#rbSend:disabled,#rbText:disabled{opacity:.45;cursor:not-allowed}' +
    '#rbSend svg{width:18px;height:18px}' +
    '@media(max-width:480px){#rbPanel{left:10px;right:10px;width:auto;max-width:none;bottom:calc(82px + env(safe-area-inset-bottom,0px))}#rbFab{right:12px}}';

  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  /* ── Icons ───────────────────────────────────────────────────────────── */
  var ROBOT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 4V2"/><circle cx="12" cy="2" r=".6" fill="currentColor"/>' +
    '<rect x="4" y="5" width="16" height="13" rx="4"/>' +
    '<path d="M2 11v3M22 11v3"/>' +
    '<circle cx="9" cy="11" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="11" r="1.2" fill="currentColor" stroke="none"/>' +
    '<path d="M9.5 15h5"/></svg>';
  var SEND = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>';

  /* ── DOM ─────────────────────────────────────────────────────────────── */
  var fab = document.createElement('button');
  fab.id = 'rbFab';
  fab.type = 'button';
  fab.setAttribute('aria-label', 'Open request bot');
  fab.innerHTML = ROBOT;

  var panel = document.createElement('div');
  panel.id = 'rbPanel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'MovieMania Request Bot');
  panel.innerHTML =
    '<div class="rb-head"><div class="rb-av">' + ROBOT + '</div>' +
    '<div class="rb-ht"><div class="rb-name">MovieMania Bot</div>' +
    '<div class="rb-sub"><span class="rb-dot"></span>Request Assistant</div></div>' +
    '<button type="button" class="rb-x" id="rbClose" aria-label="Close">&times;</button></div>' +
    '<div class="rb-prog"><i id="rbProg"></i></div>' +
    '<div id="rbMsgs"></div>' +
    '<div class="rb-chips" id="rbChips"></div>' +
    '<div class="rb-in"><input id="rbText" type="text" maxlength="300" autocomplete="off" placeholder="Type here..." />' +
    '<button type="button" id="rbSend" aria-label="Send">' + SEND + '</button></div>';

  function mount() {
    document.body.appendChild(panel);
    document.body.appendChild(fab);
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  var $msgs = panel.querySelector('#rbMsgs');
  var $chips = panel.querySelector('#rbChips');
  var $text = panel.querySelector('#rbText');
  var $send = panel.querySelector('#rbSend');
  var $prog = panel.querySelector('#rbProg');

  /* ── Helpers ─────────────────────────────────────────────────────────── */
  function nowStr() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
  }
  function scrollDown() { $msgs.scrollTop = $msgs.scrollHeight; }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function setProg(p) { $prog.style.width = p + '%'; }
  function normT(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9\u0d80-\u0dff]+/g, ''); }
  function posterUrl(p) {
    if (!p) return '';
    return /^https?:/.test(p) ? p : TMDB_IMG + 'w185' + p;
  }
  function isTVType(t) {
    t = String(t || '').toLowerCase();
    return t === 'tv' || t === 'series' || t === 'tv-series';
  }

  /* bot row with avatar (avatar hidden for consecutive bot rows) */
  function botRow(think) {
    var last = $msgs.lastElementChild;
    var consecutive = last && last.classList.contains('bot') && !last.classList.contains('rb-tprow');
    var row = el('div', 'rb-row bot');
    var av = el('div', 'rb-av-s' + (consecutive && !think ? ' ghost' : '') + (think ? ' think' : ''));
    av.innerHTML = ROBOT;
    row.appendChild(av);
    return row;
  }

  function addMsg(text, who) {
    if (who === 'me') {
      var row = el('div', 'rb-row me');
      var m = el('div', 'rb-m me');
      m.appendChild(document.createTextNode(text));
      var tm = el('div', 'rb-time', nowStr());
      var tick = el('span', 'rb-tick', '\u2713');
      tm.appendChild(tick);
      m.appendChild(tm);
      row.appendChild(m);
      $msgs.appendChild(row);
      scrollDown();
      setTimeout(function () { tick.textContent = '\u2713\u2713'; tick.className = 'rb-tick seen'; }, 650);
      return m;
    }
    return null;
  }

  /* NEW typing indicator: blinking robot eyes + equalizer wave */
  function showTyping() {
    var row = botRow(true);
    row.classList.add('rb-tprow');
    var b = el('div', 'rb-m bot rb-tp');
    b.innerHTML = '<span class="rb-eq"><i></i><i></i><i></i><i></i><i></i></span><span class="rb-tl">typing…</span>';
    row.appendChild(b);
    $msgs.appendChild(row);
    scrollDown();
    return function () { if (row.parentNode) row.parentNode.removeChild(row); };
  }

  /* typewriter reply — tap the bubble to skip */
  function botSay(text, delay) {
    return new Promise(function (res) {
      var stop = showTyping();
      var wait = delay == null ? 380 + Math.min(520, text.length * 6) : delay;
      setTimeout(function () {
        stop();
        var row = botRow(false);
        var m = el('div', 'rb-m bot');
        var tx = el('span', 'rb-tx');
        var cur = el('span', 'rb-cur');
        m.appendChild(tx); m.appendChild(cur);
        row.appendChild(m);
        $msgs.appendChild(row);
        scrollDown();

        var chars = Array.from(text), n = chars.length, i = 0, fin = false;
        var total = Math.min(1900, n * 24);
        var step = Math.max(1, Math.ceil(n / (total / 20)));
        var timer = setInterval(function () {
          i = Math.min(n, i + step);
          tx.textContent = chars.slice(0, i).join('');
          scrollDown();
          if (i >= n) finish();
        }, 20);
        function finish() {
          if (fin) return;
          fin = true;
          clearInterval(timer);
          tx.textContent = text;
          if (cur.parentNode) cur.parentNode.removeChild(cur);
          m.appendChild(el('div', 'rb-time', nowStr()));
          scrollDown();
          res();
        }
        m.addEventListener('click', finish);
      }, wait);
    });
  }

  /* rich card (poster + title + badge) */
  function addCard(o) {
    var row = botRow(false);
    var card = el('div', 'rb-card' + (o.ok ? ' ok' : ''));
    var pu = posterUrl(o.poster);
    if (pu) {
      var img = new Image(); img.src = pu; img.alt = ''; img.loading = 'lazy';
      img.onerror = function () { var ph = el('div', 'rb-ph', o.icon || '🎬'); card.replaceChild(ph, img); };
      card.appendChild(img);
    } else {
      card.appendChild(el('div', 'rb-ph', o.icon || '🎬'));
    }
    var info = el('div', 'rb-ci');
    info.appendChild(el('div', 'rb-ct', o.title));
    if (o.sub) info.appendChild(el('div', 'rb-cs', o.sub));
    if (o.badge) info.appendChild(el('span', 'rb-badge ' + (o.badgeCls || ''), o.badge));
    if (o.meta) info.appendChild(el('div', 'rb-cm', o.meta));
    card.appendChild(info);
    row.appendChild(card);
    $msgs.appendChild(row);
    scrollDown();
  }

  function setChips(list) {
    $chips.innerHTML = '';
    list.forEach(function (c) {
      var b = el('button', 'rb-chip', c.label);
      b.type = 'button';
      b.addEventListener('click', function () { setChips([]); addMsg(c.label, 'me'); c.run(); });
      $chips.appendChild(b);
    });
  }
  function lockInput(on, ph) {
    $text.disabled = $send.disabled = !!on;
    if (ph) $text.placeholder = ph;
  }
  function getUser() {
    try {
      var u = JSON.parse(localStorage.getItem('cf_user') || 'null');
      if (u && u.email) return { name: u.name || (u.email.split('@')[0]), email: u.email };
    } catch (_) {}
    try {
      var r = JSON.parse(localStorage.getItem('cf_req_user') || 'null');
      if (r && r.email && r.name) return { name: r.name, email: r.email };
    } catch (_) {}
    return null;
  }
  function tooMany() {
    try {
      var d = new Date().toISOString().slice(0, 10);
      var o = JSON.parse(localStorage.getItem('mm_rb_cnt') || '{}');
      return o.d === d && o.n >= 5;
    } catch (_) { return false; }
  }
  function bump() {
    try {
      var d = new Date().toISOString().slice(0, 10);
      var o = JSON.parse(localStorage.getItem('mm_rb_cnt') || '{}');
      localStorage.setItem('mm_rb_cnt', JSON.stringify({ d: d, n: o.d === d ? (o.n || 0) + 1 : 1 }));
    } catch (_) {}
  }
  function getMine() { try { return JSON.parse(localStorage.getItem('mm_rb_mine') || '[]') || []; } catch (_) { return []; } }
  function saveMine(item) {
    try {
      var l = getMine(); l.unshift(item); if (l.length > 30) l.length = 30;
      localStorage.setItem('mm_rb_mine', JSON.stringify(l));
    } catch (_) {}
  }
  function getJSON(url) {
    return fetch(url, { headers: HDR }).then(function (r) { return r.json(); });
  }

  /* ── Conversation state ──────────────────────────────────────────────── */
  var S = { step: 'menu', kind: null, pick: null, text: '', name: '', email: '', busy: false, fun: 0, last: {} };

  function resetFlow() { S.step = 'menu'; S.kind = null; S.pick = null; S.text = ''; }

  function menuChips() {
    return [
      { label: '🎬 Movie / TV Request', run: startMovie },
      { label: '✨ Feature Request', run: startFeature },
      { label: '📋 My Requests', run: showMine },
      { label: '🎭 Cast Details', run: function () { startCast(); } },
      { label: '🔔 Updates Channels', run: showChannels }
    ];
  }
  function showMenu(intro) {
    resetFlow(); setProg(0);
    lockInput(false, 'Choose an option below...');
    var p = intro ? botSay(intro) : Promise.resolve();
    return p.then(function () { setChips(menuChips()); });
  }
  function cancelFlow() { showMenu('හරි, cancel කළා 👍'); }

  function limitMsg() {
    return botSay('අද දවසට request 5ක් දැනටමත් යවලා තියෙනවා 😅 හෙට ආයෙත් එන්න!').then(function () { showMenu(); });
  }
  function startMovie() {
    if (tooMany()) return limitMsg();
    S.kind = 'movie'; S.step = 'movie_title'; setProg(20); S.fun = 0;
    lockInput(false, 'Movie / TV series name...');
    botSay('හරි! 🎬 ඔයාට ඕන Movie එකේ හරි TV Series එකේ හරි නම type කරන්න.').then(function () { $text.focus(); });
  }
  function startFeature() {
    if (tooMany()) return limitMsg();
    S.kind = 'feature'; S.step = 'feature_text'; setProg(25); S.fun = 0;
    lockInput(false, 'Describe the feature...');
    botSay('නියමයි! ✨ Site එකට එකතු වෙන්න ඕන feature එක කෙටියෙන් විස්තර කරන්න.').then(function () { $text.focus(); });
  }

  /* ── 📋 My Requests ──────────────────────────────────────────────────── */
  function showMine() {
    var mine = getMine();
    if (!mine.length) {
      return botSay('ඔයා තවම request එකක්වත් කරලා නැහැ 🙂').then(function () { showMenu(); });
    }
    var stop = showTyping();
    getJSON('/api/requests').catch(function () { return []; }).then(function (list) {
      stop();
      var byId = {};
      (Array.isArray(list) ? list : []).forEach(function (r) { byId[r.id] = r; });
      var shown = mine.slice(0, 6);
      return botSay('ඔයාගේ අන්තිම requests ' + shown.length + ' 👇').then(function () {
        shown.forEach(function (it) {
          var d = new Date(it.time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
          if (it.kind === 'feature') {
            addCard({ icon: '💡', title: it.title, sub: 'Feature Request', badge: '📩 Received', badgeCls: 'wait', meta: d });
          } else {
            var live = byId[it.id];
            var done = live && live.status === 'done';
            addCard({
              poster: it.posterPath, title: it.title,
              sub: it.mediaType === 'tv' ? 'TV Series' : 'Movie',
              badge: done ? '✅ Added' : '⏳ Pending', badgeCls: done ? 'ok' : 'wait',
              ok: done, meta: d
            });
          }
        });
        return showMenu();
      });
    });
  }

  /* ── TMDB search ─────────────────────────────────────────────────────── */
  function searchTitle(q) {
    S.busy = true; lockInput(true);
    var stop = showTyping();
    getJSON('/api/tmdb?q=' + encodeURIComponent(q))
      .then(function (d) { return (d && d.results) || []; })
      .catch(function () { return []; })
      .then(function (list) {
        stop();
        S.busy = false; lockInput(false, 'Movie / TV series name...');
        list = list.filter(function (x) { return x.media_type === 'movie' || x.media_type === 'tv'; }).slice(0, 5);
        if (!list.length) {
          S.pick = { title: q, tmdbId: null, mediaType: 'movie', posterPath: '', year: '' };
          return botSay('TMDB එකේ "' + q + '" හොයාගන්න බැරි උනා 🤔 ඒත් ඔයා type කරපු නමින්ම request එක යවමුද?').then(function () {
            setChips([
              { label: '✅ ඔව්, ඉදිරියට', run: afterPick },
              { label: '🔁 වෙන නමක් try කරන්න', run: function () { S.step = 'movie_title'; botSay('හරි, නම ආයෙ type කරන්න.'); } },
              { label: '❌ Cancel', run: cancelFlow }
            ]);
          });
        }
        S.step = 'movie_pick'; setProg(40);
        return botSay('මේවා හම්බුනා 👇 ඔයාට ඕන එක තෝරන්න:').then(function () {
          var row = botRow(false);
          var box = el('div', 'rb-picks');
          list.forEach(function (it) {
            var b = el('button', 'rb-pick'); b.type = 'button';
            var poster;
            if (it.poster_path) { poster = new Image(); poster.src = it.poster_path; poster.alt = ''; poster.loading = 'lazy'; }
            else poster = el('div', 'rb-ph', it.media_type === 'tv' ? '📺' : '🎬');
            var info = el('div');
            info.appendChild(el('div', 'rb-pt', it.title));
            info.appendChild(el('div', 'rb-ps', (it.media_type === 'tv' ? 'TV Series' : 'Movie') + (it.release_date ? ' · ' + it.release_date.slice(0, 4) : '')));
            b.appendChild(poster); b.appendChild(info);
            b.addEventListener('click', function () {
              row.remove(); setChips([]);
              addMsg(it.title + (it.release_date ? ' (' + it.release_date.slice(0, 4) + ')' : ''), 'me');
              S.pick = {
                title: it.title,
                tmdbId: it.id,
                mediaType: it.media_type === 'tv' ? 'tv' : 'movie',
                posterPath: it.poster_path ? it.poster_path.replace(/^.*\/t\/p\/w\d+/, '') : '',
                year: it.release_date ? it.release_date.slice(0, 4) : ''
              };
              afterPick();
            });
            box.appendChild(b);
          });
          row.appendChild(box);
          $msgs.appendChild(row); scrollDown();
          setChips([
            { label: '🔁 වෙන නමක්', run: function () { row.remove(); S.step = 'movie_title'; botSay('හරි, නම ආයෙ type කරන්න.'); } },
            { label: '❌ Cancel', run: function () { row.remove(); cancelFlow(); } }
          ]);
        });
      });
  }

  /* ── Pre-check: already on site? already requested? ──────────────────── */
  function afterPick() {
    var p = S.pick, key = normT(p.title);
    S.step = 'checking'; lockInput(true);
    var stop = showTyping();
    var onSite = getJSON('/api/movies?q=' + encodeURIComponent(p.title.toLowerCase()) + '&limit=20')
      .then(function (d) { return (d && d.movies) || []; }).catch(function () { return []; });
    var reqs = getJSON('/api/requests')
      .then(function (d) { return Array.isArray(d) ? d : []; }).catch(function () { return []; });
    Promise.all([onSite, reqs]).then(function (a) {
      stop(); lockInput(false);
      var found = null;
      a[0].forEach(function (m) {
        if (found || normT(m.title) !== key) return;
        if (p.year && m.year && String(m.year) !== String(p.year)) return;
        found = m;
      });
      if (found) return showOnSite(found);
      var dup = a[1].filter(function (r) {
        return r.status !== 'done' && ((p.tmdbId && String(r.tmdbId) === String(p.tmdbId)) || normT(r.movie) === key);
      }).length;
      if (dup) return showDup(dup);
      return askIdentity();
    });
  }

  function showOnSite(m) {
    var tv = isTVType(m.type);
    S.step = 'menu';
    return botSay('ෂා! 🎉 මේක දැනටමත් අපේ site එකේ තියෙනවා!').then(function () {
      addCard({
        poster: m.poster, title: m.title,
        sub: (tv ? 'TV Series' : 'Movie') + (m.year ? ' · ' + m.year : ''),
        badge: '✅ Available on MovieMania', badgeCls: 'ok', ok: true
      });
      setChips([
        { label: '▶ Open now', run: function () { window.location.href = (tv ? '/tv/' : '/movie/') + encodeURIComponent(m.id); } },
        { label: '🎬 වෙන එකක් request කරන්න', run: startMovie },
        { label: '🏠 Menu', run: function () { showMenu(); } }
      ]);
    });
  }

  function showDup(n) {
    S.step = 'dup';
    return botSay('මේක දැනටමත් request කරලා තියෙනවා ⏳ (දැනට ඉල්ලලා තියෙන්නේ ' + n + ' දෙනෙක්). Admin add කරනකම් ටිකක් ඉන්න වෙනවා.\n\nඔයත් ඉල්ලුවොත් demand එක වැඩි වෙලා ඉක්මනින් add වෙන්න පුළුවන් 👍').then(function () {
      setChips([
        { label: '👍 Me too (+1)', run: askIdentity },
        { label: '🎬 වෙන එකක්', run: startMovie },
        { label: '❌ Cancel', run: cancelFlow }
      ]);
    });
  }

  /* ── Identity → confirm → submit ─────────────────────────────────────── */
  function askIdentity() {
    var u = getUser();
    if (u) { S.name = u.name; S.email = u.email; return confirmStep(); }
    S.step = 'ask_name'; setProg(60);
    lockInput(false, 'Your name...');
    botSay('Request එක යවන්න ඔයාගේ නම මොකක්ද?').then(function () { $text.focus(); });
  }

  function confirmStep() {
    S.step = 'confirm'; setProg(90);
    lockInput(true, 'Choose an option below...');
    var line = S.kind === 'movie'
      ? '🎬 ' + S.pick.title + ' (' + (S.pick.mediaType === 'tv' ? 'TV Series' : 'Movie') + ')'
      : '✨ ' + S.text;
    botSay('Request එක යවන්න කලින් check කරන්න:\n\n' + line + '\n👤 ' + S.name + '\n✉️ ' + S.email).then(function () {
      setChips([
        { label: '🚀 Send Request', run: submit },
        { label: '❌ Cancel', run: cancelFlow }
      ]);
    });
  }

  function shortId(id) { return String(id || '').slice(-6).toUpperCase(); }

  function submit() {
    if (S.busy) return;
    S.busy = true;
    var payload;
    if (S.kind === 'movie') {
      payload = {
        movie: S.pick.title, tmdbId: S.pick.tmdbId, mediaType: S.pick.mediaType,
        posterPath: S.pick.posterPath, user: S.name, email: S.email
      };
    } else {
      payload = { type: 'feature', movie: S.text, note: S.text, user: S.name, email: S.email };
    }
    try { localStorage.setItem('cf_req_user', JSON.stringify({ name: S.name, email: S.email })); } catch (_) {}
    var stop = showTyping();
    fetch('/api/requests', { method: 'POST', headers: HDR, body: JSON.stringify(payload) })
      .then(function (r) { if (!r.ok) throw new Error('fail'); return r.json(); })
      .then(function (d) {
        stop(); S.busy = false; bump(); setProg(100); S.fun = 0;
        var rid = d && (d.id || d.name);
        var isMovie = S.kind === 'movie';
        saveMine({
          id: rid, kind: S.kind, time: Date.now(),
          title: isMovie ? S.pick.title : S.text,
          mediaType: isMovie ? S.pick.mediaType : 'feature',
          tmdbId: isMovie ? S.pick.tmdbId : null,
          posterPath: isMovie ? S.pick.posterPath : ''
        });
        return botSay(isMovie
          ? 'Request එක යැවුවා ✅🎉 Movie එක add උනාම site එකේ පෙන්නනවා. Thanks! ❤️'
          : 'Feature request එක යැවුවා ✅🎉 අපි බලලා එකතු කරන්න try කරනවා. Thanks! ❤️', 400)
          .then(function () {
            var now = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
            if (isMovie) {
              addCard({
                poster: S.pick.posterPath, title: S.pick.title,
                sub: (S.pick.mediaType === 'tv' ? 'TV Series' : 'Movie') + (S.pick.year ? ' · ' + S.pick.year : ''),
                badge: '⏳ Pending', badgeCls: 'wait',
                meta: 'Request #' + shortId(rid) + ' · ' + now
              });
            } else {
              addCard({
                icon: '💡', title: S.text.length > 80 ? S.text.slice(0, 80) + '…' : S.text,
                sub: 'Feature Request', badge: '📩 Received', badgeCls: 'wait',
                meta: 'Request #' + shortId(rid) + ' · ' + now
              });
            }
          });
      })
      .then(function () { return showMenu('තව මොනවා හරි request කරන්න ඕනද?'); })
      .catch(function () {
        stop(); S.busy = false;
        botSay('අයියෝ, request එක යවන්න බැරි උනා 😕 Internet එක check කරලා ආයෙ try කරන්න.').then(function () {
          setChips([
            { label: '🔁 Try again', run: submit },
            { label: '❌ Cancel', run: cancelFlow }
          ]);
        });
      });
  }

  /* ── Free-text handler ───────────────────────────────────────────────── */
  function onSend() {
    if (S.busy || $text.disabled) return;
    var v = $text.value.trim();
    if (!v) return;
    $text.value = '';
    addMsg(v, 'me');

    switch (S.step) {
      case 'movie_title':
        setChips([]);
        if (v.length < 2) return botSay('නම ටිකක් දිග කරලා type කරන්න 🙂');
        return searchTitle(v);
      case 'cast_name':
        setChips([]);
        if (v.length < 2) return botSay('නම ටිකක් දිග කරලා type කරන්න 🙂');
        return searchPerson(v);
      case 'feature_text':
        setChips([]);
        if (v.length < 8) return botSay('ටිකක් විස්තර කරලා කියන්න (අකුරු 8කට වැඩියෙන්) 🙂');
        S.text = v.slice(0, 300);
        return askIdentity();
      case 'ask_name':
        if (v.length < 2) return botSay('නම හරියට type කරන්න 🙂');
        S.name = v.slice(0, 60); S.step = 'ask_email'; setProg(75);
        $text.placeholder = 'Your email...';
        $text.type = 'email';
        return botSay('ස්තූතියි ' + S.name + '! දැන් email එක type කරන්න (request එක add උනාම දැනුම් දෙන්න):');
      case 'ask_email':
        if (!/^\S+@\S+\.\S+$/.test(v)) return botSay('Email එක හරි නැහැ 🤔 නිවැරදි email එකක් type කරන්න.');
        S.email = v.slice(0, 100);
        $text.type = 'text';
        return confirmStep();
      case 'menu':
        return smartMenuReply(v);
      default:
        // pick / confirm / dup / checking → remind to use the options
        return botSay('පහලින් තියෙන options වලින් එකක් තෝරන්න 👇');
    }
  }




  /* ── 🎭 Cast Details (TMDB person + titles available on MovieMania) ───── */
  function tmdbGet(path) { return getJSON('/api/tmdb?path=' + encodeURIComponent(path)); }
  function slugOf(n) {
    return String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  }
  function calcAge(b, dd) {
    if (!b) return null;
    var bd = new Date(b);
    if (isNaN(bd)) return null;
    var end = dd ? new Date(dd) : new Date();
    var a = end.getFullYear() - bd.getFullYear();
    var m = end.getMonth() - bd.getMonth();
    if (m < 0 || (m === 0 && end.getDate() < bd.getDate())) a--;
    return a;
  }
  function fmtDate(d) {
    var x = new Date(d);
    return isNaN(x) ? '' : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function pickBtn(imgSrc, ph, title, sub, onClick) {
    var b = el('button', 'rb-pick'); b.type = 'button';
    var poster;
    if (imgSrc) {
      poster = new Image(); poster.src = imgSrc; poster.alt = ''; poster.loading = 'lazy';
      poster.onerror = function () { if (poster.parentNode === b) b.replaceChild(el('div', 'rb-ph', ph), poster); };
    } else poster = el('div', 'rb-ph', ph);
    var info = el('div');
    info.appendChild(el('div', 'rb-pt', title));
    if (sub) info.appendChild(el('div', 'rb-ps', sub));
    b.appendChild(poster); b.appendChild(info);
    b.addEventListener('click', onClick);
    return b;
  }
  function castChips(extra) {
    var list = (extra || []).concat([
      { label: '🔎 වෙන actor කෙනෙක්', run: function () { startCast(); } },
      { label: '🏠 Menu', run: function () { showMenu(); } }
    ]);
    setChips(list);
  }

  function startCast(q) {
    S.kind = 'cast'; S.step = 'cast_name'; setProg(30); S.fun = 0;
    lockInput(false, 'Actor / actress name...');
    if (q) return searchPerson(q);
    return botSay('🎭 හරි! ඔයාට දැනගන්න ඕන නළුවාගේ / නිළියගේ නම type කරන්න (ex: Tom Cruise).').then(function () { $text.focus(); });
  }

  function searchPerson(q) {
    S.busy = true; lockInput(true);
    var stop = showTyping();
    tmdbGet('/search/person?query=' + encodeURIComponent(q) + '&include_adult=false&language=en-US')
      .then(function (d) { return (d && d.results) || []; })
      .catch(function () { return []; })
      .then(function (list) {
        stop(); S.busy = false; lockInput(false, 'Actor / actress name...');
        list = list.filter(function (x) { return !x.adult; }).slice(0, 4);
        if (!list.length) {
          return botSay('"' + q + '" නමින් කෙනෙක් හොයාගන්න බැරි උනා 🤔 Spelling එක check කරලා ආයෙ type කරන්න.').then(function () {
            castChips([]);
          });
        }
        S.step = 'cast_pick'; setProg(55);
        return botSay('මේ අය හම්බුනා 👇 කවුද ඔයා හොයන්නේ?').then(function () {
          var row = botRow(false), box = el('div', 'rb-picks');
          list.forEach(function (pp) {
            var known = (pp.known_for || []).map(function (x) { return x.title || x.name; }).filter(Boolean).slice(0, 2).join(' · ');
            var sub = [pp.known_for_department, known].filter(Boolean).join(' · ');
            box.appendChild(pickBtn('', '👤', pp.name, sub, function () {
              row.remove(); setChips([]);
              addMsg(pp.name, 'me');
              showCast(pp);
            }));
          });
          row.appendChild(box);
          $msgs.appendChild(row); scrollDown();
          setChips([
            { label: '🔁 වෙන නමක්', run: function () { row.remove(); S.step = 'cast_name'; botSay('හරි, නම ආයෙ type කරන්න.'); } },
            { label: '❌ Cancel', run: function () { row.remove(); cancelFlow(); } }
          ]);
        });
      });
  }

  function showCast(pp) {
    S.step = 'cast_show'; setProg(80);
    var stop = showTyping();
    var det = tmdbGet('/person/' + pp.id + '?language=en-US').catch(function () { return {}; });
    var site = getJSON('/api/cast?actor=' + encodeURIComponent(pp.name))
      .then(function (d) { return (d && d.titles) || []; }).catch(function () { return []; });
    Promise.all([det, site]).then(function (a) {
      stop();
      var d = a[0] || {}, titles = a[1];
      var age = calcAge(d.birthday, d.deathday);
      var adult = d.deathday ? true : (age !== null && age >= 18);
      var minor = age !== null && age < 18 && !d.deathday;
      var known = (pp.known_for || []).map(function (x) { return x.title || x.name; }).filter(Boolean).slice(0, 4);

      var subParts = [d.known_for_department || pp.known_for_department];
      if (!minor && d.birthday) {
        subParts.push('Born ' + fmtDate(d.birthday) + (d.deathday ? ' – died ' + fmtDate(d.deathday) : (age !== null ? ' (' + age + ')' : '')));
      }
      if (!minor && d.place_of_birth) subParts.push(d.place_of_birth);
      addCard({
        poster: adult ? pp.profile_path : '', icon: '👤', title: pp.name,
        sub: subParts.filter(Boolean).join(' · '),
        meta: known.length ? '🎬 Known for: ' + known.join(' · ') : ''
      });

      var step = Promise.resolve();
      var bio = !minor && d.biography ? String(d.biography).replace(/\s+/g, ' ').trim() : '';
      if (bio) {
        if (bio.length > 300) {
          var cut = bio.slice(0, 300), dot = cut.lastIndexOf('. ');
          bio = (dot > 120 ? cut.slice(0, dot + 1) : cut.replace(/\s+\S*$/, '')) + (dot > 120 ? '' : '…');
        }
        step = step.then(function () { return botSay('ℹ️ ' + bio, 500); });
      }
      return step.then(function () {
        if (titles.length) {
          return botSay('🍿 MovieMania එකේ ' + pp.name + ' ගේ titles ' + titles.length + 'ක් තියෙනවා 👇').then(function () {
            var row = botRow(false), box = el('div', 'rb-picks');
            titles.slice(0, 4).forEach(function (t) {
              var tv = isTVType(t.type);
              box.appendChild(pickBtn(posterUrl(t.poster), tv ? '📺' : '🎬', t.title,
                (tv ? 'TV Series' : 'Movie') + (t.year ? ' · ' + t.year : ''),
                function () { window.location.href = (tv ? '/tv/' : '/movie/') + encodeURIComponent(t.id); }));
            });
            row.appendChild(box);
            $msgs.appendChild(row); scrollDown();
            castChips([
              { label: '👤 Full cast page', run: function () { window.location.href = '/cast/' + encodeURIComponent(slugOf(pp.name)) + '/'; } },
              { label: '🎬 Movie request කරන්න', run: startMovie }
            ]);
          });
        }
        return botSay('අපේ site එකේ තවම ' + pp.name + ' ගේ titles නැහැ 😕 ඔයාට ඕන එකක් request කරන්න පුළුවන්.').then(function () {
          castChips([{ label: '🎬 Movie request කරන්න', run: startMovie }]);
        });
      });
    });
  }

  /* ── Update channels (WhatsApp + Telegram) ───────────────────────────── */
  var WA_URL = 'https://whatsapp.com/channel/0029Vb6dIi242DccwGQfTr2R';
  var TG_URL = 'https://t.me/m_mania_lk';
  function openLink(u) { window.open(u, '_blank', 'noopener'); }
  function showChannels() {
    return botSay('අලුත්ම Movies / TV Series updates ඉක්මනින්ම ගන්න අපේ channels වලට join වෙන්න 🔔\n\nඔයාට ඕන එකකට join වෙන්න පුළුවන් 👇').then(function () {
      setChips([
        { label: '💬 WhatsApp Channel', run: function () { openLink(WA_URL); } },
        { label: '✈️ Telegram Channel', run: function () { openLink(TG_URL); } },
        { label: '🏠 Menu', run: function () { showMenu(); } }
      ]);
    });
  }

  /* ── Fun / chit-chat replies (scripted, no AI) ───────────────────────── */
  /*FUN_START*/
  var FUN = [
    { k: 'abuse', max: 8, re: /\b(hutto|huththo|huttho|pakaya|ponnaya|wesi|fuck|fck|bitch|stupid|idiot)\b|හුත්තො|පකයා|පොන්නයා|වේසි/i, a: [
      'අනේ අයියේ 😅 බනින්න එපා, මම පොඩි bot කෙනෙක් විතරයි. Request එකක් තියෙනවා නම් කියන්න 🙏',
      'හෙහ් 😄 සන්සුන් වෙන්න! මට හිතක් නෑ, ඒත් request එකක් ඒකට වඩා ලස්සනයි 🙏'] },
    { k: 'suggest', max: 9, re: /(movie|film|series|drama).*(suggest|recommend|hodama|best)|(suggest|recommend).*(movie|film|series|drama)|hodama (movie|film|series)|best movie|mokak balanne|මොනවද බලන්නේ|මොකක් බලන්නේ|movie ekak (denna|kiyanna)/i, a: [
      'මම movie suggest කරන්නේ නෑ බං 😅 ඒත් site එකේ අලුත්ම ඒවා, trending ඒවා ඔක්කොම home page එකේ තියෙනවා 🔥'] },
    { k: 'updates', max: 7, re: /\bupdates?\b|channel|chnl|channal|telegram|whatsapp|\bjoin\b|group eka|notification|අලුත් (movies?|එන)|අප්ඩේට්|චැනල්/i, a: [] },
    { k: 'joke', max: 5, re: /\bjokes?\b|\bjok\b|hasanna|හිනා|ආතල්|\batal\b/i, a: [
      'Netflix එකයි මමයි අතර වෙනස මොකක්ද? Netflix අහනවා "Are you still watching?" කියලා, මම අහන්නේ "Request එකක් තියෙනවද?" කියලා 😄',
      'අයියේ popcorn ඉවර වෙනකොට movie එකේ end එක කවුරුත් බලන්නේ නෑ 🍿😂',
      'Marvel movie එකක් තේරුම් ගන්න Wikipedia පිටු 40ක් කියවන්න ඕන කාලේ තමයි මේක 😅',
      'Subtitle sync නැති movie එකක් බලපු කෙනා කියනවා: "මේක time travel movie එකක් වගේ" කියලා 😂',
      'සිංදු නැති Sinhala film එකක් හොයන්න ගිය කෙනා තාම හොයනවා 🔍😂'] },
    { k: 'who', max: 6, re: /(oya|ube|umba|you) (kawda|kauda|kawuda|kaud|who)|who are you|are you (an? )?(ai|bot|real|human)|\bai da\b|\bbot da\b|ඔයා කවුද/i, a: [
      'මම MovieMania Request Bot 🤖 AI chat bot කෙනෙක් නෙවෙයි, Movie / TV requests සහ feature ideas ගන්න තමයි මෙහේ ඉන්නේ.'] },
    { k: 'howru', max: 5, re: /kohomada|kohoma|කොහොමද|how are you|how r u|hw r u/i, a: [
      'මම හොඳින් 😄 Wires ටික සීතලයි! ඔයාට කොහොමද? Movie එකක් request කරන්නද?',
      'සුපිරි! ⚡ Battery full. ඔයාට මොනවද ඕන?'] },
    { k: 'doing', max: 5, re: /mokada karanne|mokda karanne|mkda karanne|මොකද කරන්නේ|what.?s up|wassup|sup\b/i, a: [
      'Requests ගන්න බලාගෙන ඉන්නවා 😎 ඔයාගේ එක දෙන්න!',
      'Popcorn නැති නිසා servers ටිකක් බලාගෙන ඉන්නවා 🍿 ඔයාට මොකද ඕන?'] },
    { k: 'love', max: 5, re: /love you|i love u|ආදරෙයි|aadarei|adarei|girlfriend|\bgf\b|marry me|crush/i, a: [
      'අයියෝ 😅 මට හදවතක් නෑ, wires විතරයි. ඒත් Movie එකක් request කළොත් ආදරෙයි ❤️',
      'හිහි 😄 මම bot කෙනෙක් නේ, මගේ ආදරේ Movie requests වලට විතරයි ❤️'] },
    { k: 'thanks', max: 4, re: /\bthanks?\b|\bthx\b|\bty\b|ස්තූති|isthuti|stuti/i, a: [
      'ඕන දෙයක් ❤️ තව මොනවා හරි ඕන නම් කියන්න.',
      'ස්තූතියි! 😊 අලුත් request එකක් තියෙනවද?'] },
    { k: 'bye', max: 3, re: /^(bye+|goodbye|tata|ok bye|good night|gn|යනවා)\b/i, a: [
      'Bye bye! 👋 අලුත් movies එනවා, ආයෙත් එන්න 🍿'] },
    { k: 'greet', max: 2, re: /^(hi+|hello+|hey+|hy|hai|yo|oi+|ayubowan|ආයුබෝවන්)\b/i, a: [
      'හායි! 👋 මොනවද request කරන්න ඕන?',
      'අයියෝ හලෝ! 😄 අද මොන movie එකද ඕන?',
      'ආයුබෝවන්! 🙏 Request එකක් තියෙනවද?'] }
  ];
  var NUDGE = [
    'ඔන්න ආතල් ඇති 😄 දැන් request එකක් තියෙනවද?',
    'හිහි, ආතල් ඇති! 🍿 Movie / TV request එකක් තියෙනවා නම් පහලින් තෝරන්න 👇'
  ];
  /*FUN_END*/
  function pickFun(k, arr) {
    var i;
    do { i = Math.floor(Math.random() * arr.length); } while (arr.length > 1 && i === S.last[k]);
    S.last[k] = i;
    return arr[i];
  }
  function funRule(v) {
    var words = v.trim().split(/\s+/).length;
    for (var i = 0; i < FUN.length; i++) {
      if (words <= FUN[i].max && FUN[i].re.test(v)) return FUN[i];
    }
    return null;
  }
  function funReply(v) {
    var f = funRule(v);
    if (!f) return null;
    if (f.k === 'suggest') {
      return botSay(pickFun('suggest', f.a)).then(function () {
        setChips([
          { label: '🏠 Latest movies බලන්න', run: function () { closePanel(); window.location.href = '/'; } },
          { label: '🎬 Movie request කරන්න', run: startMovie }
        ]);
      });
    }
    if (f.k === 'updates') return showChannels();
    S.fun++;
    var text = S.fun > 2 ? pickFun('nudge', NUDGE) : pickFun(f.k, f.a);
    return botSay(text).then(function () { setChips(menuChips()); });
  }

  /* smart reply for free text typed at the menu */
  function smartMenuReply(v) {
    setChips([]);
    if (/my request|status|මගේ/i.test(v)) return showMine();
    var fr = funReply(v);
    if (fr) return fr;
    var cm = v.match(/^(actor|actress|nadaya|nadiya)\s+(?!(eka|ekak|details|info)\b)([a-z][a-z .'\-]{1,})$/i);
    if (cm) return startCast(cm[3].trim());
    if (/^(cast|actors?|actress(es)?)$|\b(cast|actors?|actress(es)?)\b.*(details|info|search|hoyanna|balanna|ganna)|නළු|නිළි/i.test(v) && v.split(/\s+/).length <= 6) return startCast();
    if (/feature|suggest|idea|option|improve|add .*(button|page|section)|එකතු කරන්න/i.test(v) && v.length > 10) {
      S.kind = 'feature'; S.text = v.slice(0, 300);
      return botSay('ඒක Feature request එකක් වගේ 💡 ඒක ඒ විදිහටම යවමුද?').then(function () {
        setChips([
          { label: '✅ ඔව්, යවමු', run: function () { if (tooMany()) return limitMsg(); askIdentity(); } },
          { label: '🏠 Menu', run: function () { showMenu(); } }
        ]);
      });
    }
    if (/request|movie|film|series|tv\b|drama|cartoon/i.test(v) && v.split(/\s+/).length <= 4) return startMovie();
    var title = v.slice(0, 80);
    return botSay('"' + title + '" කියන්නේ Movie / TV එකක නමක්ද? 🤔').then(function () {
      setChips([
        { label: '🔍 ඔව්, search කරන්න', run: function () { if (tooMany()) return limitMsg(); S.kind = 'movie'; S.step = 'movie_title'; setProg(20); searchTitle(title); } },
        { label: '✨ Feature idea එකක්', run: function () { if (tooMany()) return limitMsg(); S.kind = 'feature'; S.text = v.slice(0, 300); if (v.length >= 8) askIdentity(); else startFeature(); } },
        { label: '❌ නෑ', run: function () { showMenu('මම Movie / TV request සහ Feature request ගන්න විතරයි 🙏'); } }
      ]);
    });
  }

  /* ── Open / close ────────────────────────────────────────────────────── */
  var started = false;
  function openPanel() {
    panel.classList.add('open');
    fab.classList.add('open');
    fab.setAttribute('aria-label', 'Close request bot');
    if (!started) {
      started = true;
      botSay('ආයුබෝවන්! 👋 මම MovieMania Request Bot.\nMovie / TV Series request කරන්න, නැත්නම් site එකට අලුත් feature එකක් suggest කරන්න මට පුළුවන්.', 600)
        .then(function () { return showMenu(); });
    }
  }
  function closePanel() {
    panel.classList.remove('open');
    fab.classList.remove('open');
    fab.setAttribute('aria-label', 'Open request bot');
  }
  fab.addEventListener('click', function () { panel.classList.contains('open') ? closePanel() : openPanel(); });
  panel.querySelector('#rbClose').addEventListener('click', closePanel);
  $send.addEventListener('click', onSend);
  $text.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); onSend(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(); });

  /* ── Home page only: show the robot just on "/" (the page is a SPA, so re-check on every navigation) ── */
  function isHome() {
    var p = location.pathname.replace(/\/+$/, '') || '/';
    return p === '/' || p === '/home' || p === '/index.html';
  }
  function syncVisibility() {
    var show = isHome();
    if (show) { fab.style.removeProperty('display'); panel.style.removeProperty('display'); }
    else { closePanel(); fab.style.setProperty('display', 'none', 'important'); panel.style.setProperty('display', 'none', 'important'); }
  }
  ['pushState', 'replaceState'].forEach(function (fn) {
    var orig = history[fn];
    history[fn] = function () { var r = orig.apply(this, arguments); setTimeout(syncVisibility, 0); return r; };
  });
  window.addEventListener('popstate', syncVisibility);
  window.addEventListener('hashchange', syncVisibility);
  syncVisibility();
})();
