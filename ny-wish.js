/* MovieManiaLK 2027: simple text intro + wish. Once per visit, until 7 Jan 2027. */
(function(){
  if (Date.now() > new Date(2027, 0, 8)) return;
  fetch('/api/notice', { headers: { 'X-Frontend-Access': 'true', 'X-Verified': 'true' } })
    .then(r => r.ok ? r.json() : null).then(d => { if (d && d.nyWish) show(); }).catch(() => {});
  function show(){
  try { if (sessionStorage.getItem('nyWish')) return; sessionStorage.setItem('nyWish', 1); } catch (_) {}
  const root = document.createElement('div');
  root.innerHTML = `<style>
.nyw{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:28px;background:#000;color:#fff;text-align:center;font-family:Manrope,sans-serif}
.nyw>div{grid-area:1/1}
.nyi{font-size:20px;font-weight:800;animation:nyi 1.8s both;pointer-events:none}
.nym{animation:nyf .9s 1.8s both}
.nym strong{display:block;font-size:clamp(84px,28vw,180px);font-weight:800;line-height:1.1;letter-spacing:-.04em}
.nym p{line-height:1.9;margin:8px 0 20px;color:#ccc}
.nym time{display:block;margin-bottom:28px;color:#e6cc95;font-variant-numeric:tabular-nums}
.nym button{border:1px solid #fff5;border-radius:99px;background:none;color:#fff;padding:13px 36px;font:700 15px Manrope,sans-serif;cursor:pointer}
@keyframes nyi{0%{opacity:0}30%,70%{opacity:1}100%{opacity:0}}
@keyframes nyf{from{opacity:0;visibility:hidden}}
@media(prefers-reduced-motion:reduce){.nyi{display:none}.nym{animation:none}}
</style><div class="nyw" role="dialog" aria-modal="true" aria-label="Happy New Year 2027">
<div class="nyi">MovieManiaLK</div>
<div class="nym"><strong>2027</strong><p>සුබ අලුත් අවුරුද්දක් වේවා!</p><time></time><button type="button">Watch Movies</button></div></div>`;
  document.body.append(root);
  // Fireworks behind the text
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const wrap = root.querySelector('.nyw'), c = document.createElement('canvas'), x = c.getContext('2d');
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    c.setAttribute('aria-hidden', 'true');
    wrap.prepend(c);
    let sparks = [], next = 0;
    const frame = now => {
      if (!root.isConnected) return;
      if (c.width !== c.clientWidth || c.height !== c.clientHeight) { c.width = c.clientWidth; c.height = c.clientHeight; }
      x.clearRect(0, 0, c.width, c.height);
      if (now > next) {
        const px = Math.random() * c.width, py = Math.random() * c.height * .45, h = [45, 350, 200, 130][Math.random() * 4 | 0];
        for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283, v = 1 + Math.random() * 3; sparks.push({px, py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, h, l: 1}); }
        next = now + 900;
      }
      sparks = sparks.filter(q => q.l > 0);
      sparks.forEach(q => { q.px += q.vx; q.py += q.vy; q.vy += .03; q.l -= .014; x.fillStyle = `hsla(${q.h},90%,65%,${q.l})`; x.fillRect(q.px, q.py, 3, 3); });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  root.querySelector('button').onclick = () => root.remove();
  const t = root.querySelector('time'), p = n => String(n).padStart(2, '0');
  const target = window.nyTarget || new Date(2027, 0, 1).getTime();
  (function tick(){
    if (!root.isConnected) return;
    const s = Math.ceil((target - Date.now()) / 1000);
    t.textContent = s > 0 ? `${p(s / 3600 | 0)}:${p((s / 60 | 0) % 60)}:${p(s % 60)}` : 'Happy New Year!';
    setTimeout(tick, 250);
  })();
  }
})();
