/* Groups the final download buttons into "Direct Download" + "Telegram" (+ WhatsApp) sections.
   Works with movie.html, home.html and tv.html without touching their render code. */
(function () {
  var gw = document.getElementById('dlGateway');
  if (!gw) return;

  var ICON = {
    dd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 11l5 5 5-5M4 20h16"/></svg>',
    tg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.5 3.5L2.8 10.7c-.9.4-.9 1.1-.2 1.3l4.8 1.5 1.8 5.6c.2.6.4.8.8.8s.6-.2.8-.4l2.3-2.3 4.7 3.5c.9.5 1.5.2 1.7-.8l3-14.2c.3-1.2-.4-1.7-1.2-1.4zM8.6 13.2l9.6-6c.5-.3.9-.1.5.2l-7.8 7.1-.3 3.3z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.600-4-4.700-4.200-.1-.2-1.100-1.500-1.100-2.800s.7-2 1-2.300c.2-.3.500-.3.700-.3h.5c.2 0 .4 0 .6.500l.8 2c.1.2.1.400 0 .5l-.4.600c-.1.200-.3.3-.1.600.600 1 1.3 1.7 2.3 2.2.3.200.5.100.7-.1l.7-.9c.2-.2.400-.2.600-.1l1.9.9c.2.100.4.200.5.300.1.200.1.800-.1 1.3z"/></svg>',
    go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>'
  };
  var TITLE = { dd: 'Direct Download', tg: 'Telegram', wa: 'WhatsApp' };
  var SUB = { dd: 'Fast direct servers', tg: 'Get the file inside Telegram', wa: 'Get the file on WhatsApp' };

  function kind(b) {
    return b.classList.contains('dlg-tg') ? 'tg' : b.classList.contains('dlg-wa') ? 'wa' : 'dd';
  }
  function txt(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function nice(label, k, i, total) {
    if (k === 'tg') return total > 1 ? 'Telegram ' + (i + 1) : 'Open in Telegram';
    if (k === 'wa') return 'Open in WhatsApp';
    var m = /(\d+)/.exec(label);
    if (m) return 'Server ' + m[1];
    return label ? label.charAt(0) + label.slice(1).toLowerCase() : 'Server ' + (i + 1);
  }

  function group() {
    var s3 = gw.querySelector('.dlg-s3');
    if (!s3 || s3.getAttribute('data-grouped')) return;
    var btns = [].slice.call(s3.querySelectorAll('.dlg-s3-dlbtn'));
    if (!btns.length) return;
    s3.setAttribute('data-grouped', '1');

    var buckets = { dd: [], tg: [], wa: [] };
    btns.forEach(function (b) { buckets[kind(b)].push(b); });

    var wrap = document.createElement('div');
    wrap.className = 'dlg-groups';
    ['dd', 'tg', 'wa'].forEach(function (k) {
      var list = buckets[k];
      if (!list.length) return;
      var sec = document.createElement('section');
      sec.className = 'dlg-grp dlg-grp-' + k;
      sec.innerHTML =
        '<header class="dlg-grp-h"><span class="dlg-grp-ico">' + ICON[k] + '</span>' +
        '<span class="dlg-grp-t"><b>' + TITLE[k] + '</b><small>' + SUB[k] + '</small></span>' +
        '<span class="dlg-grp-n">' + list.length + '</span></header><div class="dlg-grp-b"></div>';
      var body = sec.querySelector('.dlg-grp-b');
      list.forEach(function (b, i) {
        var label = txt(b.querySelector('.dlg-s3-dlbtn-label'));   // "Download 720p (857 MB)"
        var badge = txt(b.querySelector('.dlg-s3-srvbadge'));      // "DL SERVER 1"
        var info = label.replace(/^Download\s*/i, '');
        b.style.marginTop = '';
        b.classList.add('dlg-row');
        b.innerHTML =
          '<span class="dlg-row-ico">' + ICON[k] + '</span>' +
          '<span class="dlg-row-mid"><span class="dlg-row-t">' + nice(badge, k, i, list.length) + '</span>' +
          '<span class="dlg-row-s">' + (info || 'Download') + '</span></span>' +
          '<span class="dlg-row-go">' + ICON.go + '</span>';
        body.appendChild(b);
      });
      wrap.appendChild(sec);
    });
    // place the groups where the first button was
    var anchor = s3.querySelector('.dlg-sub-notice');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(wrap, anchor);
    else s3.appendChild(wrap);
  }

  new MutationObserver(group).observe(gw, { childList: true, subtree: true });
})();
