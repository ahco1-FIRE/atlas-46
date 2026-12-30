/* Ground heights for the Topographic view: hills in light and shade, contour lines, and the height and slope of any spot. Worked out on the tablet from one file. No internet. */
'use strict';
self.TOPO = (() => {
  const FT = 3.28084, N = 64;
  const can = () => typeof DecompressionStream === 'function';
  async function open(buf) {
    const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    const z = new Uint8Array(await new Response(new Blob([new Uint8Array(buf, 4 + n)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const { nx, ny, dx, dy, per } = h, all = nx * ny, H = new Int16Array(all); if (z.length !== all * 2) throw new Error('heights file is short');
    for (let r = 0, k = 0; r < ny; r++) for (let c = 0; c < nx; c++, k++) H[k] = (c ? H[k - 1] : r ? H[k - nx] : 0) + ((z[k] | z[k + all] << 8) << 16 >> 16);
    const get = (c, r) => H[Math.max(0, Math.min(ny - 1, r)) * nx + Math.max(0, Math.min(nx - 1, c))];
    /* Feet above sea level, or null off the map. */
    function at(x, y) { const u = (x - h.x) / dx, v = (y - h.y) / dy, c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r; if (c < 0 || r < 0 || c > nx - 2 || r > ny - 2) return null; return ((get(c, r) * (1 - a) + get(c + 1, r) * a) * (1 - b) + (get(c, r + 1) * (1 - a) + get(c + 1, r + 1) * a) * b) / per; }
    /* Slope in percent, over about 130 feet. squeeze: how much shorter a step east is than a step north. */
    function slope(x, y, squeeze, yard) { const e = 20 / (squeeze * yard), n = 20 / yard, q = [at(x - e, y), at(x + e, y), at(x, y - n), at(x, y + n)]; return q.includes(null) ? null : Math.round(Math.hypot(q[1] - q[0], q[3] - q[2]) / (40 * FT) * 100); }
    const kept = new Map();
    /* One square of N by N steps, s heights apart. step: feet between lines, 0 for none. */
    function tile(s, i, j, sun, squeeze, yard) {
      const key = `${s}_${i}_${j}_${sun}`, old = kept.get(key); if (old) { kept.delete(key); kept.set(key, old); return old; }
      const cv = document.createElement('canvas'), M = N + 2; cv.width = cv.height = M; const g = cv.getContext('2d'), im = g.createImageData(M, M), px = im.data, c0 = i * N * s, r0 = j * N * s, ex = 1 / (per * FT * 2 * s * dx * squeeze * yard), ey = 1 / (per * FT * 2 * s * dy * yard), up = Math.min(6, 2 + Math.log2(s));
      for (let v = 0; v < M; v++) for (let u = 0; u < M; u++) {
        const c = c0 + (u - 1) * s, r = r0 + (v - 1) * s, gx = (get(c + s, r) - get(c - s, r)) * ex * up, gy = (get(c, r + s) - get(c, r - s)) * ey * up, l = Math.max(0, (.5 * gx - .5 * gy + .7071) / Math.sqrt(1 + gx * gx + gy * gy)), k = ((M - 1 - v) * M + u) * 4; /* the light comes from the northwest, the way printed maps do it */
        if (sun) { const q = .55 + .62 * l; px[k] = Math.min(255, 244 * q); px[k + 1] = Math.min(255, 240 * q); px[k + 2] = Math.min(255, 226 * q); } else { const q = l * 1.42; px[k] = 34 * q; px[k + 1] = 46 * q; px[k + 2] = 48 * q; } px[k + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      const step = s < 3 ? 20 : s < 5 ? 50 : s < 9 ? 100 : 0, thin = [], thick = [], names = [], gap = step * per;
      if (step) { const each = new Map(); for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
        const c = c0 + u * s, r = r0 + v * s; if (c < 0 || r < 0 || c + s >= nx || r + s >= ny) continue;
        const a = get(c, r) + .01, b = get(c + s, r) + .01, d = get(c + s, r + s) + .01, e = get(c, r + s) + .01, lo = Math.min(a, b, d, e), hi = Math.max(a, b, d, e), X = h.x + c * dx, Y = h.y + r * dy, sx = s * dx, sy = s * dy;
        for (let L = Math.ceil(lo / gap) * gap; L < hi; L += gap) {
          const q = []; if (a < L !== b < L) q.push(X + sx * (L - a) / (b - a), Y); if (b < L !== d < L) q.push(X + sx, Y + sy * (L - b) / (d - b)); if (e < L !== d < L) q.push(X + sx * (L - e) / (d - e), Y + sy); if (a < L !== e < L) q.push(X, Y + sy * (L - a) / (e - a));
          const main = L % (gap * 5) === 0, to = main ? thick : thin; to.push(q[0], q[1], q[2], q[3]); if (q.length > 4) to.push(q[4], q[5], q[6], q[7]);
          if (main) { const m = Math.hypot(u - N / 2, v - N / 2), w = each.get(L); if (!w || m < w[0]) each.set(L, [m, q[0], q[1], q[2], q[3], L / per]); }
        } } each.forEach(w => names.push(w.slice(1))); }
      const t = { cv, thin: new Float32Array(thin), thick: new Float32Array(thick), names, step, x0: h.x + (c0 - 1.5 * s) * dx, y0: h.y + (r0 - 1.5 * s) * dy, wx: M * s * dx, wy: M * s * dy }; kept.set(key, t); while (kept.size > 160) kept.delete(kept.keys().next().value); return t;
    }
    /* Which squares cover x0..x1, y0..y1 when a step is `dots` wide on the screen for each map unit. */
    function cover(x0, y0, x1, y1, dots) { let s = 1; while (s < 32 && s * dx * dots < 5) s *= 2; const a = N * s * dx, b = N * s * dy, out = []; for (let i = Math.max(0, Math.floor((x0 - h.x) / a)); i <= Math.floor((Math.min(x1, h.x + (nx - 1) * dx) - h.x) / a); i++) for (let j = Math.max(0, Math.floor((y0 - h.y) / b)); j <= Math.floor((Math.min(y1, h.y + (ny - 1) * dy) - h.y) / b); j++) out.push([s, i, j]); return out; }
    return { at, slope, tile, cover, has: (s, i, j, sun) => kept.has(`${s}_${i}_${j}_${sun}`), clear: () => kept.clear(), size: () => kept.size };
  }
  return { open, can };
})();
