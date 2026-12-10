/* ══════════════════════════════════════════════════════════════════════════
   MovieMania LK — Request Bot (floating chat widget)
   - Red robot button on the LEFT side; click → chat popup
   - The bot ONLY takes: 🎬 Movie / TV requests  and  ✨ Feature requests
   - Self-contained: injects its own CSS + DOM. Add to any page with:
       <script src="/req-bot.js?v=1" defer></script>
   Talks to: GET /api/tmdb?q=...   POST /api/requests
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__mmReqBot) return;
  window.__mmReqBot = true;

  var HDR = { 'Content-Type': 'application/json', 'X-Frontend-Access': 'true', 'X-Verified': 'true' };
  var TMDB_IMG = 'https://image.tmdb.org/t/p/';

  /* ── CSS ─────────────────────────────────────────────────────────────── */
  var css = '' +
    '#rbFab{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));width:56px;height:56px;border-radius:50%;border:0;background:#e8262a;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:9998;box-shadow:0 6px 20px rgba(232,38,42,.45),0 2px 6px rgba(0,0,0,.5);transition:transform .15s ease;-webkit-tap-highlight-color:transparent}' +
    '#rbFab:hover{transform:scale(1.07)}#rbFab:active{transform:scale(.95)}' +
    '#rbFab svg{width:30px;height:30px}' +
    '#rbFab::after{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid #e8262a;animation:rbPulse 2.4s ease-out infinite;pointer-events:none}' +
    '#rbFab.open::after{display:none}' +
    '@keyframes rbPulse{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.6);opacity:0}}' +
    '#rbPanel{position:fixed;left:16px;bottom:calc(84px + env(safe-area-inset-bottom,0px));width:350px;max-width:calc(100vw - 20px);height:min(540px,calc(100vh - 110px));background:#141110;color:#f2ece2;border:1px solid rgba(255,255,255,.08);border-radius:18px;display:flex;flex-direction:column;overflow:hidden;z-index:9999;box-shadow:0 18px 50px rgba(0,0,0,.65);font-family:"Nunito",system-ui,-apple-system,Segoe UI,Roboto,sans-serif;opacity:0;transform:translateY(14px) scale(.97);pointer-events:none;transition:opacity .18s ease,transform .18s ease;transform-origin:bottom left}' +
    '#rbPanel.open{opacity:1;transform:none;pointer-events:auto}' +
    '.rb-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:linear-gradient(135deg,#e8262a,#b81418);flex-shrink:0}' +
    '.rb-av{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.18);display:flex;align-items:center;justify-content:center;flex-shrink:0}' +
    '.rb-av svg{width:24px;height:24px;color:#fff}' +
    '.rb-ht{flex:1;min-width:0}.rb-name{font-weight:800;font-size:14.5px;line-height:1.2}' +
    '.rb-sub{font-size:11px;opacity:.9;display:flex;align-items:center;gap:5px}' +
    '.rb-dot{width:7px;height:7px;border-radius:50%;background:#4ade80;display:inline-block}' +
    '.rb-x{background:rgba(255,255,255,.15);border:0;color:#fff;width:30px;height:30px;border-radius:50%;font-size:18px;line-height:1;cursor:pointer}' +
    '.rb-x:hover{background:rgba(255,255,255,.28)}' +
    '#rbMsgs{flex:1;overflow-y:auto;padding:14px 12px 6px;display:flex;flex-direction:column;gap:8px;scroll-behavior:smooth;overscroll-behavior:contain}' +
    '#rbMsgs::-webkit-scrollbar{width:5px}#rbMsgs::-webkit-scrollbar-thumb{background:rgba(255,255,255,.12);border-radius:5px}' +
    '.rb-m{max-width:84%;padding:9px 12px;border-radius:14px;font-size:13.5px;line-height:1.5;word-wrap:break-word;overflow-wrap:anywhere;white-space:pre-wrap;animation:rbIn .2s ease}' +
    '@keyframes rbIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
    '.rb-m.bot{background:#241f1c;border:1px solid rgba(255,255,255,.06);border-bottom-left-radius:4px;align-self:flex-start}' +
    '.rb-m.me{background:#e8262a;color:#fff;border-bottom-right-radius:4px;align-self:flex-end}' +
    '.rb-time{font-size:9.5px;opacity:.5;margin-top:3px;text-align:right}' +
    '.rb-typing{display:flex;gap:4px;padding:12px 14px}' +
    '.rb-typing i{width:6px;height:6px;border-radius:50%;background:#9a928a;animation:rbDot 1.1s infinite}' +
    '.rb-typing i:nth-child(2){animation-delay:.15s}.rb-typing i:nth-child(3){animation-delay:.3s}' +
    '@keyframes rbDot{0%,60%,100%{transform:translateY(0);opacity:.4}30%{transform:translateY(-4px);opacity:1}}' +
    '.rb-chips{display:flex;flex-wrap:wrap;gap:7px;padding:2px 12px 8px;flex-shrink:0}' +
    '.rb-chip{background:transparent;color:#f2ece2;border:1px solid rgba(232,38,42,.6);border-radius:18px;padding:7px 13px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit}' +
    '.rb-chip:hover{background:rgba(232,38,42,.18)}' +
    '.rb-picks{display:flex;flex-direction:column;gap:7px;align-self:stretch}' +
    '.rb-pick{display:flex;align-items:center;gap:10px;background:#241f1c;border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:7px;cursor:pointer;text-align:left;color:inherit;font-family:inherit;width:100%}' +
    '.rb-pick:hover{border-color:#e8262a;background:#2c2623}' +
    '.rb-pick img,.rb-ph{width:38px;height:56px;border-radius:6px;object-fit:cover;flex-shrink:0;background:#3a322d;display:flex;align-items:center;justify-content:center;font-size:16px}' +
    '.rb-pt{font-size:13px;font-weight:800;line-height:1.25}.rb-ps{font-size:11px;opacity:.6;margin-top:2px}' +
    '.rb-in{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(255,255,255,.07);flex-shrink:0;background:#141110}' +
    '#rbText{flex:1;min-width:0;background:#241f1c;border:1px solid rgba(255,255,255,.1);border-radius:20px;color:#f2ece2;padding:10px 14px;font-size:16px;font-family:inherit;outline:none}' +
    '#rbText:focus{border-color:#e8262a}#rbText::placeholder{color:#8d857d}' +
    '#rbSend{width:40px;height:40px;border-radius:50%;border:0;background:#e8262a;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0}' +
    '#rbSend:disabled,#rbText:disabled{opacity:.45;cursor:not-allowed}' +
    '#rbSend svg{width:18px;height:18px}' +
    '@media(max-width:480px){#rbPanel{left:10px;right:10px;width:auto;max-width:none;bottom:calc(82px + env(safe-area-inset-bottom,0px))}#rbFab{left:12px}}';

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
    '<div id="rbMsgs"></div>' +
    '<div class="rb-chips" id="rbChips"></div>' +
    '<div class="rb-in"><input id="rbText" type="text" maxlength="300" autocomplete="off" placeholder="Type here..." />' +
    '<button type="button" id="rbSend" aria-label="Send">' + SEND + '</button></div>';

  function mount() {
    document.body.appendChild(panel);
    document.body.appendChild(fab);
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  var $msgs, $chips, $text, $send;
  function refs() {
    $msgs = panel.querySelector('#rbMsgs');
    $chips = panel.querySelector('#rbChips');
    $text = panel.querySelector('#rbText');
    $send = panel.querySelector('#rbSend');
  }
  refs();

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
  function addMsg(text, who) {
    var m = el('div', 'rb-m ' + who);
    m.appendChild(document.createTextNode(text));
    m.appendChild(el('div', 'rb-time', nowStr()));
    $msgs.appendChild(m);
    scrollDown();
    return m;
  }
  function botSay(text, delay) {
    return new Promise(function (res) {
      var t = el('div', 'rb-m bot rb-typing');
      t.innerHTML = '<i></i><i></i><i></i>';
      $msgs.appendChild(t);
      scrollDown();
      setTimeout(function () {
        t.remove();
        addMsg(text, 'bot');
        res();
      }, delay == null ? 550 : delay);
    });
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

  /* ── Conversation state ──────────────────────────────────────────────── */
  var S = { step: 'menu', kind: null, pick: null, text: '', name: '', email: '', busy: false };

  function resetFlow() { S.step = 'menu'; S.kind = null; S.pick = null; S.text = ''; }

  function showMenu(intro) {
    resetFlow();
    lockInput(false, 'Choose an option below...');
    var p = intro ? botSay(intro) : Promise.resolve();
    return p.then(function () {
      setChips([
        { label: '🎬 Movie / TV Request', run: startMovie },
        { label: '✨ Feature Request', run: startFeature }
      ]);
    });
  }

  function startMovie() {
    if (tooMany()) {
      return botSay('අද දවසට request 5ක් දැනටමත් යවලා තියෙනවා 😅 හෙට ආයෙත් එන්න!').then(function () { showMenu(); });
    }
    S.kind = 'movie'; S.step = 'movie_title';
    lockInput(false, 'Movie / TV series name...');
    botSay('හරි! 🎬 ඔයාට ඕන Movie එකේ හරි TV Series එකේ හරි නම type කරන්න.').then(function () { $text.focus(); });
  }
  function startFeature() {
    if (tooMany()) {
      return botSay('අද දවසට request 5ක් දැනටමත් යවලා තියෙනවා 😅 හෙට ආයෙත් එන්න!').then(function () { showMenu(); });
    }
    S.kind = 'feature'; S.step = 'feature_text';
    lockInput(false, 'Describe the feature...');
    botSay('නියමයි! ✨ Site එකට එකතු වෙන්න ඕන feature එක කෙටියෙන් විස්තර කරන්න.').then(function () { $text.focus(); });
  }

  function searchTitle(q) {
    S.busy = true; lockInput(true);
    var typing = el('div', 'rb-m bot rb-typing');
    typing.innerHTML = '<i></i><i></i><i></i>';
    $msgs.appendChild(typing); scrollDown();
    fetch('/api/tmdb?q=' + encodeURIComponent(q), { headers: HDR })
      .then(function (r) { return r.json(); })
      .then(function (d) { return (d && d.results) || []; })
      .catch(function () { return []; })
      .then(function (list) {
        typing.remove();
        S.busy = false; lockInput(false, 'Movie / TV series name...');
        list = list.filter(function (x) { return x.media_type === 'movie' || x.media_type === 'tv'; }).slice(0, 5);
        if (!list.length) {
          S.pick = { title: q, tmdbId: null, mediaType: 'movie', posterPath: '' };
          return botSay('TMDB එකේ "' + q + '" හොයාගන්න බැරි උනා 🤔 ඒත් ඔයා type කරපු නමින්ම request එක යවමුද?').then(function () {
            setChips([
              { label: '✅ ඔව්, යවන්න', run: askIdentity },
              { label: '🔁 වෙන නමක් try කරන්න', run: function () { S.step = 'movie_title'; botSay('හරි, නම ආයෙ type කරන්න.'); } },
              { label: '❌ Cancel', run: function () { showMenu('හරි, cancel කළා.'); } }
            ]);
          });
        }
        S.step = 'movie_pick';
        return botSay('මේවා හම්බුනා 👇 ඔයාට ඕන එක තෝරන්න:').then(function () {
          var box = el('div', 'rb-picks');
          list.forEach(function (it) {
            var b = el('button', 'rb-pick'); b.type = 'button';
            var poster = it.poster_path
              ? (function () { var i = new Image(); i.src = it.poster_path; i.alt = ''; i.loading = 'lazy'; return i; })()
              : el('div', 'rb-ph', it.media_type === 'tv' ? '📺' : '🎬');
            var info = el('div');
            info.appendChild(el('div', 'rb-pt', it.title));
            info.appendChild(el('div', 'rb-ps', (it.media_type === 'tv' ? 'TV Series' : 'Movie') + (it.release_date ? ' · ' + it.release_date.slice(0, 4) : '')));
            b.appendChild(poster); b.appendChild(info);
            b.addEventListener('click', function () {
              box.remove(); setChips([]);
              addMsg(it.title + (it.release_date ? ' (' + it.release_date.slice(0, 4) + ')' : ''), 'me');
              S.pick = {
                title: it.title,
                tmdbId: it.id,
                mediaType: it.media_type === 'tv' ? 'tv' : 'movie',
                posterPath: it.poster_path ? it.poster_path.replace(/^.*\/t\/p\/w\d+/, '') : ''
              };
              askIdentity();
            });
            box.appendChild(b);
          });
          $msgs.appendChild(box); scrollDown();
          setChips([
            { label: '🔁 වෙන නමක්', run: function () { box.remove(); S.step = 'movie_title'; botSay('හරි, නම ආයෙ type කරන්න.'); } },
            { label: '❌ Cancel', run: function () { box.remove(); showMenu('හරි, cancel කළා.'); } }
          ]);
        });
      });
  }

  function askIdentity() {
    var u = getUser();
    if (u) { S.name = u.name; S.email = u.email; return confirmStep(); }
    S.step = 'ask_name';
    lockInput(false, 'Your name...');
    botSay('Request එක යවන්න ඔයාගේ නම මොකක්ද?').then(function () { $text.focus(); });
  }

  function confirmStep() {
    S.step = 'confirm';
    lockInput(true, 'Choose an option below...');
    var line = S.kind === 'movie'
      ? '🎬 ' + S.pick.title + ' (' + (S.pick.mediaType === 'tv' ? 'TV Series' : 'Movie') + ')'
      : '✨ ' + S.text;
    botSay('Request එක යවන්න කලින් check කරන්න:\n\n' + line + '\n👤 ' + S.name + '\n✉️ ' + S.email).then(function () {
      setChips([
        { label: '🚀 Send Request', run: submit },
        { label: '❌ Cancel', run: function () { showMenu('හරි, cancel කළා.'); } }
      ]);
    });
  }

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
    var typing = el('div', 'rb-m bot rb-typing');
    typing.innerHTML = '<i></i><i></i><i></i>';
    $msgs.appendChild(typing); scrollDown();
    fetch('/api/requests', { method: 'POST', headers: HDR, body: JSON.stringify(payload) })
      .then(function (r) { if (!r.ok) throw new Error('fail'); return r.json(); })
      .then(function () {
        typing.remove(); S.busy = false; bump();
        return botSay(S.kind === 'movie'
          ? 'Request එක යැවුවා ✅ Movie එක add උනාම site එකේ පෙන්නනවා. Thanks! ❤️'
          : 'Feature request එක යැවුවා ✅ අපි බලලා එකතු කරන්න try කරනවා. Thanks! ❤️', 400);
      })
      .then(function () { return showMenu('තව මොනවා හරි request කරන්න ඕනද?'); })
      .catch(function () {
        typing.remove(); S.busy = false;
        botSay('අයියෝ, request එක යවන්න බැරි උනා 😕 Internet එක check කරලා ආයෙ try කරන්න.').then(function () {
          setChips([
            { label: '🔁 Try again', run: submit },
            { label: '❌ Cancel', run: function () { showMenu(); } }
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
    setChips([]);
    addMsg(v, 'me');

    switch (S.step) {
      case 'movie_title':
        if (v.length < 2) return botSay('නම ටිකක් දිග කරලා type කරන්න 🙂');
        return searchTitle(v);
      case 'feature_text':
        if (v.length < 8) return botSay('ටිකක් විස්තර කරලා කියන්න (අකුරු 8කට වැඩියෙන්) 🙂');
        S.text = v.slice(0, 300);
        return askIdentity();
      case 'ask_name':
        if (v.length < 2) return botSay('නම හරියට type කරන්න 🙂');
        S.name = v.slice(0, 60); S.step = 'ask_email';
        $text.placeholder = 'Your email...';
        $text.type = 'email';
        return botSay('ස්තූතියි ' + S.name + '! දැන් email එක type කරන්න (request එක add උනාම දැනුම් දෙන්න):');
      case 'ask_email':
        if (!/^\S+@\S+\.\S+$/.test(v)) return botSay('Email එක හරි නැහැ 🤔 නිවැරදි email එකක් type කරන්න.');
        S.email = v.slice(0, 100);
        $text.type = 'text';
        return confirmStep();
      default:
        // menu / pick / confirm → bot only handles requests
        return botSay('සමාවෙන්න 🙏 මම Movie / TV request සහ Feature request ගන්න විතරයි. පහලින් එකක් තෝරන්න 👇').then(function () {
          if (S.step === 'menu') {
            setChips([
              { label: '🎬 Movie / TV Request', run: startMovie },
              { label: '✨ Feature Request', run: startFeature }
            ]);
          }
        });
    }
  }

  /* ── Open / close ────────────────────────────────────────────────────── */
  var started = false;
  function openPanel() {
    panel.classList.add('open');
    fab.classList.add('open');
    fab.setAttribute('aria-label', 'Close request bot');
    if (!started) {
      started = true;
      botSay('ආයුබෝවන්! 👋 මම MovieMania Request Bot.\nMovie / TV Series request කරන්න, නැත්නම් site එකට අලුත් feature එකක් suggest කරන්න මට පුළුවන්.', 500)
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
})();
