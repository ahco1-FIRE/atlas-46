/* The offline map. Draws everything from the directory's own numbers, so there are no map pictures to download and nothing that needs a signal. */
'use strict';
self.PlanMap = (canvas, book, M, hooks) => {
  const g = canvas.getContext('2d', { alpha: false }), { D, squeeze } = book, P = D.places;
  const NIGHT = { ground: '#12181c', water: '#1d4257', stream: '#2c5f7c', build: '#3a464e', edge: '#5b6b75', road: ['#d08a3a', '#b98242', '#c9b98a', '#76858f', '#5a6871'], name: '#f4f7f8', halo: '#0b0f12', door: '#b9c4ca', border: '#7b8a94', rail: '#8b98a1', trail: '#7be08f', zone: '#f23b3b' };
  const SUN = { ground: '#f3f1ea', water: '#9fcdea', stream: '#6fb0d8', build: '#cdc6b8', edge: '#8d8676', road: ['#c4600a', '#c4600a', '#9a7b16', '#5c6166', '#8b8f93'], name: '#000', halo: '#fff', door: '#333', border: '#777', rail: '#444', trail: '#0a6b2a', zone: '#c40f0f' };
  const WIDE = [16, 9, 13, 8, 6], MIN = [2.6, 1.6, 2.2, .8, .5]; /* road width in meters, and the thinnest it is ever drawn */
  let look = NIGHT, w = 0, h = 0, dpr = 1, cx = D.size[0] / 2, cy = D.size[1] / 2, z = .05, pin = null, me = null, extra = {}, show = new Set(), lastMs = 0;
  /* cx, cy: the middle of the screen in map steps. z: screen dots for each step, north to south. */
  const sx = x => (x - cx) * squeeze * z + w / 2, sy = y => h / 2 - (y - cy) * z, back = (px, py) => [(px - w / 2) / (squeeze * z) + cx, cy - (py - h / 2) / z];

  /* Everything is sorted into squares once, so a close-up only touches what is near it. */
  const CELL = 1000, bins = {}, put = (kind, x0, y0, x1, y1, v) => { const b = bins[kind] ||= new Map(); for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let c = Math.floor(y0 / CELL); c <= Math.floor(y1 / CELL); c++) { const k = a * 1000 + c; b.has(k) ? b.get(k).push(v) : b.set(k, [v]); } };
  const lines = (kind, list, get, extra) => list.forEach((r, k) => { const s = get(r), p = new Int32Array(s.length); let x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < s.length; i += 2) { p[i] = x += s[i]; p[i + 1] = y += s[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } put(kind, x0, y0, x1, y1, { p, k, x0, y0, x1, y1, ...extra(r) }); });
  lines('roads', M.roads, r => r[2], r => ({ c: r[0], n: M.names[r[1]] })); lines('buildings', M.buildings, r => r, () => ({})); lines('water', M.water, r => r[1], r => ({ n: r[0] })); const shapes = (kind, list) => list.forEach(s => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of s.r) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } put(kind, x0, y0, x1, y1, { p: s.r, many: true, x0, y0, x1, y1 }); }); shapes('ponds', (D.ponds || []).map(p => ({ r: p[2].map(book.chain) }))); shapes('flood', book.flood); shapes('hv', book.lines); shapes('trails', book.trails); lines('streams', M.streams, r => r[1], () => ({})); lines('rail', M.rail, r => r[1], () => ({})); lines('border', M.border, r => r[1], () => ({}));
  for (let j = 0; j < book.N; j++) put('doors', P.x[j], P.y[j], P.x[j], P.y[j], j);
  const around = kind => { const b = bins[kind]; if (!b) return []; const [x0, y1] = back(0, 0), [x1, y0] = back(w, h), out = new Set(); for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let c = Math.floor(y0 / CELL); c <= Math.floor(y1 / CELL); c++) (b.get(a * 1000 + c) || []).forEach(v => { if (v.p === undefined || !(v.x1 < x0 || v.x0 > x1 || v.y1 < y0 || v.y0 > y1)) out.add(v); }); return [...out]; };
  const trace = (list) => { g.beginPath(); for (const r of list) for (const p of r.many ? r.p : [r.p]) { g.moveTo(sx(p[0]), sy(p[1])); for (let i = 2; i < p.length; i += 2) g.lineTo(sx(p[i]), sy(p[i + 1])); } };

  function text(s, x, y, size, color, turn = 0, weight = 600) { g.save(); g.translate(x, y); if (turn) g.rotate(turn); g.font = `${weight} ${size}px Barlow,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = look.halo; g.lineJoin = 'round'; g.strokeText(s, 0, 0); g.fillStyle = color; g.fillText(s, 0, 0); g.restore(); }
  /* Symbols: shape and letters as well as color, so they still read for someone who cannot tell the colors apart. */
  function mark(m, x, y, r) {
    const s = hooks.symbol(m); g.beginPath();
    if (s.shape === 'square') g.rect(x - r, y - r * .8, r * 2, r * 1.6); else if (s.shape === 'triangle') { g.moveTo(x, y - r * 1.15); g.lineTo(x + r * 1.15, y + r * .85); g.lineTo(x - r * 1.15, y + r * .85); g.closePath(); } else g.arc(x, y, r, 0, 7);
    g.fillStyle = s.fill; g.fill(); g.lineWidth = 2; g.strokeStyle = s.ring || '#0b0f12'; g.stroke();
    if (r > 8 && s.text) { g.font = `700 ${s.text.length > 2 ? r * .85 : r * 1.15}px Barlow,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = s.ink || '#0b0f12'; g.fillText(s.text, x, y + (s.shape === 'triangle' ? r * .22 : 1)); }
    if (s.hollow) { g.beginPath(); g.arc(x, y, r * .55, 0, 7); g.fillStyle = look.ground; g.fill(); }
    if (s.cross) { g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.lineWidth = 3; g.strokeStyle = '#ff2a2a'; g.stroke(); }
  }
  let drawn = []; /* what can be tapped right now */
  function draw() {
    const t0 = performance.now(), m = z / PLANS.YARD; /* m: screen dots for each meter */
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = look.ground; g.fillRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
    trace([...around('water'), ...around('ponds')]); g.fillStyle = look.water; g.fill('evenodd');
    if (show.has('lines')) { trace(around('flood')); g.fillStyle = 'rgba(64,156,255,.28)'; g.fill('evenodd'); }
    if (m > .03) { trace(around('streams')); g.strokeStyle = look.stream; g.lineWidth = Math.max(1, m * 2.5); g.stroke(); }
    if (m > .22) { trace(around('buildings')); g.fillStyle = look.build; g.fill(); if (m > .6) { g.strokeStyle = look.edge; g.lineWidth = 1; g.stroke(); } }
    trace(around('border')); g.setLineDash([10, 7]); g.strokeStyle = look.border; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]);
    trace(around('rail')); g.strokeStyle = look.rail; g.lineWidth = Math.max(1.4, m * 3); g.setLineDash([9, 5]); g.stroke(); g.setLineDash([]);
    const roads = around('roads').filter(r => m > .045 || r.c < 3);
    for (const c of [4, 3, 1, 2, 0]) { trace(roads.filter(r => r.c === c)); g.strokeStyle = look.road[c]; g.lineWidth = Math.max(MIN[c], WIDE[c] * m * .8); g.stroke(); }
    if (show.has('lines')) { trace(around('hv')); g.strokeStyle = '#d24bff'; g.lineWidth = 3; g.setLineDash([14, 6, 3, 6]); g.stroke(); g.setLineDash([]); }
    if (show.has('boxes')) for (const q of D.zones) { g.beginPath(); for (let i = 0; i < q.p.length; i += 2) i ? g.lineTo(sx(q.p[i]), sy(q.p[i + 1])) : g.moveTo(sx(q.p[i]), sy(q.p[i + 1])); g.closePath(); g.strokeStyle = look.zone; g.lineWidth = 3; g.stroke(); }
    if (show.has('trails')) { trace(around('trails')); g.strokeStyle = look.halo; g.lineWidth = 5; g.stroke(); g.strokeStyle = look.trail; g.lineWidth = 2.6; g.setLineDash([7, 5]); g.stroke(); g.setLineDash([]); }
    /* street names, one for each street in each part of the screen */
    const said = [], clear = (x, y, d) => !said.some(q => Math.hypot(q[0] - x, q[1] - y) < d), used = new Map();
    if (m > .12) for (const r of roads.filter(r => r.n && r.n !== 'Unnamed Segment' && (r.c < 3 || m > .28)).sort((a, b) => a.c - b.c)) {
      const p = r.p; let best = 0, at = 0; for (let i = 2; i < p.length; i += 2) { const mx = sx((p[i] + p[i - 2]) / 2), my = sy((p[i + 1] + p[i - 1]) / 2), d = Math.hypot(sx(p[i]) - sx(p[i - 2]), sy(p[i + 1]) - sy(p[i - 1])); if (d > best && mx > 20 && mx < w - 20 && my > 20 && my < h - 20) { best = d; at = i; } }
      if (!at) continue; const long = Math.hypot((r.x1 - r.x0) * squeeze, r.y1 - r.y0) * z, x = sx((p[at] + p[at - 2]) / 2), y = sy((p[at + 1] + p[at - 1]) / 2); if (long < r.n.length * 5.5 || !clear(x, y, 62)) continue;
      const before = used.get(r.n); if (before && before.some(q => Math.hypot(q[0] - x, q[1] - y) < 380)) continue; before ? before.push([x, y]) : used.set(r.n, [[x, y]]); said.push([x, y]);
      let a = Math.atan2(sy(p[at + 1]) - sy(p[at - 1]), sx(p[at]) - sx(p[at - 2])); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; text(r.n, x, y, 15, look.name, a);
    }
    if (m > 1.1) for (const j of around('doors')) { const x = sx(P.x[j]), y = sy(P.y[j]); text(P.n[j], x, y, m > 2 ? 15 : 12.5, look.door); }
    if (m < .2) for (const [n, x, y] of M.towns) { const a = sx(x), b = sy(y); if (a > 0 && a < w && b > 0 && b < h) text(n, a, b, 17, look.name, 0, 700); }
    if (show.has('boxes')) for (const q of D.zones) { let x = 0, y = 0; const n = q.p.length / 2; for (let i = 0; i < q.p.length; i += 2) { x += q.p[i] / n; y += q.p[i + 1] / n; } text(q.n, sx(x), sy(y), 18, look.zone, 0, 700); }
    drawn = []; for (const q of [...D.hydrants, ...D.items]) { if (!show.has(hooks.group(q))) continue; const x = sx(q.x), y = sy(q.y); if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue; drawn.push([x, y, q]); }
    /* With only a few things on the screen they can be big, even zoomed all the way out. */
    const few = drawn.length < 70, r = m > .55 ? 15 : m > .2 || few ? 12 : m > .09 || drawn.length < 160 ? 7 : 4; for (const [x, y, q] of drawn) mark(q, x, y, r);
    if (show.has('trails') && m > .35) { const at = []; for (const t of book.trails) { const p = t.r[0], i = (p.length >> 2) * 2, x = sx(p[i]), y = sy(p[i + 1]); if (x < 60 || x > w - 60 || y < 20 || y > h - 20 || at.some(q => Math.hypot(q[0] - x, q[1] - y) < 90 || q[2] === t.t && Math.hypot(q[0] - x, q[1] - y) < 320)) continue; at.push([x, y, t.t]); text(t.t + (t.color ? ` (${t.color})` : ''), x, y - 10, 14, look.trail); } }
    if (extra.ring) { const x = sx(extra.ring.x), y = sy(extra.ring.y), r = extra.ring.r * m; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = 'rgba(255,75,75,.2)'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#0b0f12'; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = '#ff4b4b'; g.stroke(); }
    if (extra.path && extra.path.length) { const p = extra.path; for (const [c, l] of [['#0b0f12', 9], ['#ffd23e', 5]]) { g.beginPath(); p.forEach((q, k) => k ? g.lineTo(sx(q.x), sy(q.y)) : g.moveTo(sx(q.x), sy(q.y))); g.strokeStyle = c; g.lineWidth = l; g.stroke(); } p.forEach((q, k) => { g.beginPath(); g.arc(sx(q.x), sy(q.y), k && k < p.length - 1 ? 6 : 10, 0, 7); g.fillStyle = '#ffd23e'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0b0f12'; g.stroke(); }); }
    if (me) { const x = sx(me.x), y = sy(me.y); g.beginPath(); g.arc(x, y, Math.max(12, me.far * m), 0, 7); g.fillStyle = 'rgba(64,156,255,.22)'; g.fill(); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = '#409cff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    if (pin) { const x = sx(pin.x), y = sy(pin.y); g.beginPath(); g.arc(x, y, 24, 0, 7); g.lineWidth = 5; g.strokeStyle = '#0b0f12'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#f23b3b'; g.stroke(); g.beginPath(); g.arc(x, y, 4, 0, 7); g.fillStyle = '#f23b3b'; g.fill(); }
    /* scale bar, in feet */
    const h0 = h, low = canvas.dataset.low ? +canvas.dataset.low : 0; h -= low; const step = [50, 100, 200, 500, 1000, 2500, 5280, 10560, 26400].find(f => f / PLANS.FEET * m > 60) || 26400, len = step / PLANS.FEET * m; g.strokeStyle = look.name; g.lineWidth = 3; g.beginPath(); g.moveTo(14, h - 20); g.lineTo(14, h - 14); g.lineTo(14 + len, h - 14); g.lineTo(14 + len, h - 20); g.stroke(); text(step < 5280 ? step + ' ft' : step / 5280 + ' mi', 14 + len / 2, h - 28, 14, look.name); h = h0;
    lastMs = performance.now() - t0;
  }
  let queued = 0; const soon = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); };
  const limits = () => { z = Math.min(9, Math.max(Math.min(w / (D.size[0] * squeeze), h / D.size[1]) * .9, z)); cx = Math.min(D.size[0], Math.max(0, cx)); cy = Math.min(D.size[1], Math.max(0, cy)); };
  let first0 = null;
  function fit() { const b = canvas.getBoundingClientRect(); if (!b.width || !b.height) return; const first = !w; w = b.width; h = b.height; dpr = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); if (first) { z = 0; if (first0) { const [a, b, c, d] = first0; cx = (a + c) / 2; cy = (b + d) / 2; z = Math.min(w / ((c - a) * squeeze + 1), (h - 80) / (d - b + 1)) * .92; } } limits(); draw(); }
  function zoom(k, px = w / 2, py = h / 2) { const [a, b] = back(px, py); z *= k; limits(); cx = a - (px - w / 2) / (squeeze * z); cy = b + (py - h / 2) / z; limits(); soon(); }
  function go(x, y, m) { cx = x; cy = y; if (m) z = m * PLANS.YARD; limits(); draw(); }

  /* fingers: drag to move, two fingers to zoom, tap to ask */
  const down = new Map(); let moved = 0, many = false, start = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); if (!down.size) { moved = 0; many = false; start = Date.now(); } else many = true; down.set(e.pointerId, [e.offsetX, e.offsetY]); });
  canvas.addEventListener('pointermove', e => { const was = down.get(e.pointerId); if (!was) return; const now = [e.offsetX, e.offsetY], other = [...down.entries()].find(([k]) => k !== e.pointerId);
    if (other) { const o = other[1], a = Math.hypot(was[0] - o[0], was[1] - o[1]), b = Math.hypot(now[0] - o[0], now[1] - o[1]); cx -= (now[0] - was[0]) / 2 / (squeeze * z); cy += (now[1] - was[1]) / 2 / z; if (a > 10) zoom(b / a, (now[0] + o[0]) / 2, (now[1] + o[1]) / 2); }
    else { cx -= (now[0] - was[0]) / (squeeze * z); cy += (now[1] - was[1]) / z; limits(); soon(); }
    moved += Math.hypot(now[0] - was[0], now[1] - was[1]); down.set(e.pointerId, now); });
  const up = e => { const was = down.get(e.pointerId); down.delete(e.pointerId); if (!was || e.type === 'pointercancel' || down.size || many || moved > 12 || Date.now() - start > 900) return;
    const hit = drawn.map(([x, y, q]) => [Math.hypot(x - was[0], y - was[1]), q]).filter(r => r[0] < 30).sort((a, b) => a[0] - b[0]), [x, y] = back(...was); hooks.tap(x, y, hit.map(r => r[1]), z / PLANS.YARD); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 400), e.offsetX, e.offsetY); }, { passive: false });
  new ResizeObserver(fit).observe(canvas);
  return { start: (...b) => { first0 = b; }, go, zoom, draw, fit, pin: p => { pin = p; draw(); }, me: p => { me = p; draw(); }, over: o => { extra = { ...extra, ...o }; draw(); }, layers: s => { show = s; draw(); }, sun: on => { look = on ? SUN : NIGHT; draw(); }, state: () => ({ cx, cy, m: z / PLANS.YARD, ms: lastMs, drawn: drawn.length, w, h }), spot: (x, y) => [sx(x), sy(y)] };
};
