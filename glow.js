/* zentra dev. — app icon color helper (classic script, shared by index.html and app.html)
   zentraGlow.sample(url) -> Promise<[r,g,b] | null>
   zentraGlow.vars(rgb)   -> CSS custom properties string for color-themed beta UI */
(function () {
  var cache = {};
  var DEFAULT = [25, 136, 216];

  function sample(url) {
    return new Promise(function (resolve) {
      if (!url) return resolve(null);
      if (cache[url] !== undefined) return resolve(cache[url]);
      try { var c = sessionStorage.getItem('zentra_glow_' + url); if (c) { cache[url] = JSON.parse(c); return resolve(cache[url]); } } catch (e) { /* ignore */ }
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.decoding = 'async';
      im.onload = function () {
        var rgb = null;
        try {
          var N = 28, cv = document.createElement('canvas');
          cv.width = cv.height = N;
          var cx = cv.getContext('2d', { willReadFrequently: true });
          cx.drawImage(im, 0, 0, N, N);
          var d = cx.getImageData(0, 0, N, N).data;
          var B = 12, buckets = [];
          for (var k = 0; k < B; k++) buckets.push({ w: 0, r: 0, g: 0, b: 0 });
          var mr = 0, mg = 0, mb = 0, mc = 0;
          for (var i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 200) continue;
            var r = d[i], g = d[i + 1], b = d[i + 2];
            var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
            var lum = (mx + mn) / 510, sat = mx === 0 ? 0 : (mx - mn) / mx;
            if (lum > 0.94 || lum < 0.06) continue;
            mr += r; mg += g; mb += b; mc++;
            if (sat < 0.18) continue;
            var h, dd = mx - mn;
            if (mx === r) h = ((g - b) / dd) % 6; else if (mx === g) h = (b - r) / dd + 2; else h = (r - g) / dd + 4;
            h = (h * 60 + 360) % 360;
            var bk = buckets[Math.floor(h / (360 / B)) % B];
            var w = sat * sat * (0.4 + (1 - Math.abs(lum - 0.5)));
            bk.w += w; bk.r += r * w; bk.g += g * w; bk.b += b * w;
          }
          var best = null;
          buckets.forEach(function (x) { if (x.w > 0 && (!best || x.w > best.w)) best = x; });
          if (best && best.w > 0.5) rgb = [best.r / best.w, best.g / best.w, best.b / best.w];
          else if (mc > 8) rgb = [mr / mc, mg / mc, mb / mc];
          if (rgb) {
            var avg = (rgb[0] + rgb[1] + rgb[2]) / 3;
            rgb = rgb.map(function (v) { return Math.max(0, Math.min(255, Math.round(avg + (v - avg) * 1.25))); });
          }
        } catch (e) { rgb = null; /* canvas blocked by CORS */ }
        cache[url] = rgb;
        try { if (rgb) sessionStorage.setItem('zentra_glow_' + url, JSON.stringify(rgb)); } catch (e) { /* ignore */ }
        resolve(rgb);
      };
      im.onerror = function () { cache[url] = null; resolve(null); };
      im.src = url;
    });
  }

  function mix(rgb, t) { return rgb.map(function (v) { return Math.round(v + (255 - v) * t); }); }

  function parts(rgb) {
    var c = (rgb || DEFAULT).map(function (v) { return Math.max(0, Math.min(255, Math.round(v))); });
    var lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    return {
      glow: c.join(', '),
      lt: mix(c, 0.38).join(', '),
      text: mix(c, 0.6).join(', '),
      ink: lum > 0.6 ? '#0b0b0e' : '#ffffff'
    };
  }

  function vars(rgb) {
    var p = parts(rgb);
    return '--glow:' + p.glow + ';--glow-lt:' + p.lt + ';--glow-text:' + p.text + ';--glow-ink:' + p.ink + ';';
  }

  function applyTo(el, rgb) {
    var p = parts(rgb);
    el.style.setProperty('--glow', p.glow);
    el.style.setProperty('--glow-lt', p.lt);
    el.style.setProperty('--glow-text', p.text);
    el.style.setProperty('--glow-ink', p.ink);
  }

  window.zentraGlow = { sample: sample, vars: vars, applyTo: applyTo };
})();
