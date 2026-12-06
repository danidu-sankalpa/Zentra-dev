/* zentra dev. — magic orb (toolbar). A glowing, rippling ring that sends small
   APK / web / code icons out of the toolbar and pulls them back in. */
(function () {
  var host = document.querySelector('[data-orb]');
  if (!host || !host.appendChild) return;
  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }

  var S = 108, dpr = Math.min(window.devicePixelRatio || 1, 2), C = S / 2, R = 15, RMAX = 40, TAU = Math.PI * 2;
  var cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(S * dpr);
  cv.style.cssText = 'position:absolute;left:50%;top:50%;width:' + S + 'px;height:' + S + 'px;transform:translate(-50%,-50%);pointer-events:none;z-index:5';
  cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  var ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  var ANGLES = [-110, -70, 190, 150, 70, 110].map(function (d) { return d * Math.PI / 180; });
  var KINDS = [
    { color: '#3ddc84', glyph: 'android' },
    { color: '#1988D8', glyph: 'web' },
    { color: '#8b5cf6', glyph: 'code' }
  ];
  var PERIOD = 7.2;

  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }
  function easeIn(x) { return x * x * x; }

  function glyph(kind, r) {
    ctx.save();
    ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
    ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var k = r / 6.5;
    ctx.scale(k, k);
    if (kind === 'android') {
      ctx.beginPath(); ctx.arc(0, 1.2, 3.3, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-2, -1.4); ctx.lineTo(-3.1, -3.4); ctx.moveTo(2, -1.4); ctx.lineTo(3.1, -3.4); ctx.stroke();
      ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.arc(-1.2, 0, 0.55, 0, TAU); ctx.arc(1.2, 0, 0.55, 0, TAU); ctx.fill();
    } else if (kind === 'web') {
      ctx.beginPath(); ctx.arc(0, 0, 3.8, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 1.7, 3.8, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-3.8, 0); ctx.lineTo(3.8, 0); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-1.3, -2.7); ctx.lineTo(-3.9, 0); ctx.lineTo(-1.3, 2.7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1.3, -2.7); ctx.lineTo(3.9, 0); ctx.lineTo(1.3, 2.7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.8, -3); ctx.lineTo(-0.8, 3); ctx.stroke();
    }
    ctx.restore();
  }

  function chip(x, y, scale, alpha, kind) {
    var r = 6.5 * scale;
    if (r < 0.5 || alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(x, y);
    ctx.shadowColor = kind.color; ctx.shadowBlur = 9;
    ctx.fillStyle = kind.color;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, r - 0.5, 0, TAU); ctx.stroke();
    glyph(kind.glyph, r);
    ctx.restore();
  }

  function ring(t, pulse) {
    ctx.save();
    ctx.translate(C, C);
    // outer aura
    var g = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 2.3);
    g.addColorStop(0, 'rgba(99,102,241,0)');
    g.addColorStop(0.5, 'rgba(99,102,241,' + (0.30 + 0.30 * pulse).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(99,102,241,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 2.3, 0, TAU); ctx.fill();
    // luminous glass core (no dark centre)
    var d = ctx.createRadialGradient(-3, -4, 1, 0, 0, R);
    d.addColorStop(0, 'rgba(255,255,255,0.95)');
    d.addColorStop(0.45, 'rgba(196,181,253,0.55)');
    d.addColorStop(1, 'rgba(99,102,241,0.38)');
    ctx.fillStyle = d; ctx.beginPath(); ctx.arc(0, 0, R - 0.5, 0, TAU); ctx.fill();
    // layered wobbling rings
    var N = 72, L = 6;
    for (var k = 0; k < L; k++) {
      ctx.beginPath();
      for (var i = 0; i <= N; i++) {
        var a = i / N * TAU;
        var w = Math.sin(a * 3 + t * 1.25 + k * 0.62) * 1.25 + Math.sin(a * 5 - t * 1.8 + k * 1.05) * 0.8 + Math.sin(a * 2 + t * 0.75 + k * 1.7) * 1.0;
        w *= (0.55 + k * 0.13) * (1 + pulse * 0.7);
        var r = R - 0.6 + w;
        var x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      var last = k === L - 1;
      ctx.strokeStyle = last ? 'rgba(99,82,240,0.95)' : 'rgba(' + (120 + k * 10) + ',' + (100 + k * 6) + ',255,' + (0.38 + k * 0.06 + pulse * 0.25).toFixed(3) + ')';
      ctx.lineWidth = last ? 1.3 : 0.9;
      ctx.shadowColor = 'rgba(124,104,255,0.95)';
      ctx.shadowBlur = last ? 7 : 3;
      ctx.stroke();
    }
    ctx.restore();
  }

  function frame(tms, still) {
    var t = tms / 1000;
    ctx.clearRect(0, 0, S, S);
    var pulse = 0, items = [];
    if (!still) {
      for (var k = 0; k < KINDS.length; k++) {
        var tt = t + k * PERIOD / KINDS.length;
        var n = Math.floor(tt / PERIOD), u = (tt % PERIOD) / PERIOD;
        var ang = ANGLES[(n + k * 2) % ANGLES.length] + (((n * 37 + k * 11) % 20) - 10) * 0.012 + u * 0.35;
        var rad, sc, al;
        if (u < 0.42) { var e = easeOut(u / 0.42); rad = R * 0.2 + (RMAX - R * 0.2) * e; sc = 0.2 + 0.8 * e; al = Math.min(1, u / 0.08); }
        else if (u < 0.6) { rad = RMAX + Math.sin((u - 0.42) * 22) * 1.8; sc = 1; al = 1; }
        else { var b = easeIn((u - 0.6) / 0.4); rad = RMAX - (RMAX - R * 0.55) * b; sc = 1 - 0.55 * b; al = 1 - Math.max(0, (u - 0.88) / 0.12); }
        var v = u > 0.5 ? u : u + 1;
        pulse = Math.max(pulse, Math.exp(-Math.pow((v - 0.97) * 16, 2)));
        items.push({ x: C + Math.cos(ang) * rad, y: C + Math.sin(ang) * rad, sc: sc, al: al, kind: KINDS[k], behind: u >= 0.88 });
      }
    }
    ring(t, still ? 0 : pulse);
    items.forEach(function (it) { chip(it.x, it.y, it.sc, it.al, it.kind); });
  }

  if (reduce) { frame(0, true); return; }

  var raf = 0, visible = true;
  function loop(now) {
    frame(now, false);
    raf = requestAnimationFrame(loop);
  }
  function start() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; visible ? start() : stop(); }).observe(host);
  }
  start();
})();
