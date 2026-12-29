/* The offline map. Draws everything from the directory's own numbers, so nothing needs a signal. Aerial photos lie on top of it where the tablet has them. */
'use strict';
self.PlanMap = (canvas, book, M, hooks) => {
  const g = canvas.getContext('2d', { alpha: false }), { D, squeeze } = book, P = D.places;
  const NIGHT = { ground: '#12181c', water: '#1d4257', stream: '#2c5f7c', build: '#3a464e', edge: '#5b6b75', road: ['#d08a3a', '#b98242', '#c9b98a', '#76858f', '#5a6871'], name: '#f4f7f8', halo: '#0b0f12', door: '#b9c4ca', border: '#7b8a94', rail: '#8b98a1', trail: '#7be08f', zone: '#f23b3b' };
  const SUN = { ground: '#f3f1ea', water: '#9fcdea', stream: '#6fb0d8', build: '#cdc6b8', edge: '#8d8676', road: ['#c4600a', '#c4600a', '#9a7b16', '#5c6166', '#8b8f93'], name: '#000', halo: '#fff', door: '#333', border: '#777', rail: '#444', trail: '#0a6b2a', zone: '#c40f0f' };
  const WIDE = [16, 9, 13, 8, 6], MIN = [2.6, 1.6, 2.2, .8, .5]; /* road width in meters, and the thinnest it is ever drawn */
  let look = NIGHT, w = 0, h = 0, dpr = 1, cx = D.size[0] / 2, cy = D.size[1] / 2, z = .05, pin = null, me = null, extra = {}, show = new Set(), always = new Set(), lastMs = 0;
  const far = D.far || [0, 0, D.size[0], D.size[1]]; /* the roads reach across the county, past where the addresses stop */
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
  /* ---- aerial photos: square pictures, four sharpness levels. Only what is on the screen is opened, and the newest ones are kept ready. ---- */
  let air = null, airOn = false; const pics = new Map(), KEEP = (navigator.deviceMemory || 4) < 4 ? 80 : 150;
  const square = (n, i, j) => { const k = air.span[n]; return [((i * air.dx * k) - D.from[0]) * 1e5, ((j * air.dy * k) - D.from[1]) * 1e5, air.dx * k * 1e5, air.dy * k * 1e5]; };
  function photos(m) {
    const s = m * dpr, first = s > 2.9 ? 0 : s > 1.3 ? 1 : s > .6 ? 2 : 3, names = ['b', 'a', 'h', 'c'], [x0, y1] = back(0, 0), [x1, y0] = back(w, h), used = new Set(); let any = false;
    if (s < .2) return false; g.imageSmoothingQuality = 'medium';
    for (let q = 3; q >= first; q--) { /* the soft ones go down first, so there is never a hole while a sharp one opens */
      const n = names[q], t = air.t[n], k = air.span[n], i0 = Math.floor((D.from[0] + x0 / 1e5) / (air.dx * k)), i1 = Math.floor((D.from[0] + x1 / 1e5) / (air.dx * k)), j0 = Math.floor((D.from[1] + y0 / 1e5) / (air.dy * k)), j1 = Math.floor((D.from[1] + y1 / 1e5) / (air.dy * k)); if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const id = n + i + '_' + j, r = t.get(i + '_' + j); if (!r) continue; any = true; used.add(id); let p = pics.get(id); if (p) { pics.delete(id); pics.set(id, p); }
        if (!p && (q === first || (q === first + 1 && first === 0))) { p = { im: null }; pics.set(id, p); hooks.picture(r).then(b => b ? createImageBitmap(b) : null).then(im => { p.im = im; if (pics.get(id) !== p) im && im.close(); else soon(); }).catch(() => {}); }
        if (p && p.im) { const [x, y, a, b] = square(n, i, j), left = Math.round(sx(x) * dpr) / dpr, right = Math.round(sx(x + a) * dpr) / dpr, top = Math.round(sy(y + b) * dpr) / dpr, low = Math.round(sy(y) * dpr) / dpr; g.drawImage(p.im, left, top, right - left, low - top); } }
    }
    for (const [id, p] of pics) { if (pics.size <= KEEP) break; if (used.has(id)) continue; /* never throw out a square that is on the screen */ pics.delete(id); if (p.im) p.im.close(); }
    return any;
  }
  let drawn = []; /* what can be tapped right now */
  function draw() {
    const t0 = performance.now(), m = z / PLANS.YARD; /* m: screen dots for each meter */
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = look.ground; g.fillRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
    trace([...around('water'), ...around('ponds')]); g.fillStyle = look.water; g.fill('evenodd');
    if (show.has('lines')) { trace(around('flood')); g.fillStyle = 'rgba(64,156,255,.28)'; g.fill('evenodd'); }
    if (m > .03) { trace(around('streams')); g.strokeStyle = look.stream; g.lineWidth = Math.max(1, m * 2.5); g.stroke(); }
    if (m > .22) { trace(around('buildings')); g.fillStyle = look.build; g.fill(); if (m > .6) { g.strokeStyle = look.edge; g.lineWidth = 1; g.stroke(); } }
    const bare = look, over = airOn && air && photos(m); if (over) look = { ...SUN, name: '#fff', halo: '#0b0f12', door: '#fff', border: '#fff', trail: '#7be08f', zone: '#ff5a5a', road: ['#ffb84d', '#ffb84d', '#ffe9a8', '#fff', '#fff'] }; /* on a photo: white words, and thin see-through roads */
    trace(around('border')); g.setLineDash([10, 7]); g.strokeStyle = look.border; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]);
    trace(around('rail')); g.strokeStyle = look.rail; g.lineWidth = Math.max(1.4, m * 3); g.setLineDash([9, 5]); g.stroke(); g.setLineDash([]);
    const roads = around('roads').filter(r => m > .045 || r.c < 3);
    for (const c of [4, 3, 1, 2, 0]) { trace(roads.filter(r => r.c === c)); g.strokeStyle = look.road[c]; g.lineWidth = over ? c < 3 ? 2 : 1 : Math.max(MIN[c], WIDE[c] * m * .8); g.globalAlpha = over ? .55 : 1; g.stroke(); } g.globalAlpha = 1;
    if (show.has('lines')) { trace(around('hv')); g.strokeStyle = '#d24bff'; g.lineWidth = 3; g.setLineDash([14, 6, 3, 6]); g.stroke(); g.setLineDash([]); }
    if (show.has('boxes')) for (const q of D.zones) { g.beginPath(); for (let i = 0; i < q.p.length; i += 2) i ? g.lineTo(sx(q.p[i]), sy(q.p[i + 1])) : g.moveTo(sx(q.p[i]), sy(q.p[i + 1])); g.closePath(); g.strokeStyle = look.zone; g.lineWidth = 3; g.stroke(); }
    if (show.has('trails')) { trace(around('trails')); g.strokeStyle = look.halo; g.lineWidth = 5; g.stroke(); g.strokeStyle = look.trail; g.lineWidth = 2.6; g.setLineDash([7, 5]); g.stroke(); g.setLineDash([]); }
    /* street names, one for each street in each part of the screen */
    const said = [], clear = (x, y, d) => !said.some(q => Math.hypot(q[0] - x, q[1] - y) < d), used = new Map();
    if (m > .12) for (const r of roads.filter(r => r.n && r.n !== 'Unnamed Segment' && !/^FR | TO .*(\b[NSEW]B\b|I-|US |RT )|\bRAMP\b/i.test(r.n) && (r.c < 3 || m > .28)).sort((a, b) => a.c - b.c)) {
      const p = r.p; let best = 0, at = 0; for (let i = 2; i < p.length; i += 2) { const mx = sx((p[i] + p[i - 2]) / 2), my = sy((p[i + 1] + p[i - 1]) / 2), d = Math.hypot(sx(p[i]) - sx(p[i - 2]), sy(p[i + 1]) - sy(p[i - 1])); if (d > best && mx > 20 && mx < w - 20 && my > 20 && my < h - 20) { best = d; at = i; } }
      if (!at) continue; const long = Math.hypot((r.x1 - r.x0) * squeeze, r.y1 - r.y0) * z, x = sx((p[at] + p[at - 2]) / 2), y = sy((p[at + 1] + p[at - 1]) / 2); if (long < r.n.length * 5.5 || !clear(x, y, 62)) continue;
      const before = used.get(r.n); if (before && before.some(q => Math.hypot(q[0] - x, q[1] - y) < 380)) continue; before ? before.push([x, y]) : used.set(r.n, [[x, y]]); said.push([x, y]);
      let a = Math.atan2(sy(p[at + 1]) - sy(p[at - 1]), sx(p[at]) - sx(p[at - 2])); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; text(r.n, x, y, 15, look.name, a);
    }
    /* House numbers never pile up: where several share a spot, like apartments, the lowest shows with a plus. */
    if (m > 1.1) { const px = m > 2 ? 15 : 12.5, kept = []; for (const j of around('doors').sort((a, b) => parseInt(P.n[a]) - parseInt(P.n[b]) || a - b)) { const x = sx(P.x[j]), y = sy(P.y[j]), wide = P.n[j].length * px * .36, hit = kept.find(q => Math.abs(q[0] - x) < q[2] + wide && Math.abs(q[1] - y) < px * 1.15); if (hit) hit[4] ||= P.n[hit[3]] !== P.n[j]; else kept.push([x, y, wide, j, false]); } for (const q of kept) text(P.n[q[3]] + (q[4] ? '+' : ''), q[0], q[1], px, look.door); }
    if (m < .2) for (const [n, x, y] of M.towns) { const a = sx(x), b = sy(y); if (a > 0 && a < w && b > 0 && b < h && clear(a, b, m < .045 ? 70 : 40)) { said.push([a, b]); text(n, a, b, m < .045 ? 14 : 17, look.name, 0, 700); } }
    if (show.has('boxes')) for (const q of D.zones) { let x = 0, y = 0; const n = q.p.length / 2; for (let i = 0; i < q.p.length; i += 2) { x += q.p[i] / n; y += q.p[i + 1] / n; } text(q.n, sx(x), sy(y), 18, look.zone, 0, 700); }
    drawn = []; const rest = [], put1 = q => { const x = sx(q.x), y = sy(q.y); if (x < -20 || x > w + 20 || y < -20 || y > h + 20) return; (always.has(q) ? drawn : rest).push([x, y, q]); };
    const wide = m < .045; /* looking at the whole county, only the fire houses are worth drawing */ for (const q of D.hydrants) if (show.has('hydrants') && !(wide && show.has('stations')) || always.has(q)) put1(q); for (const q of D.items) if (always.has(q) || show.has(hooks.group(q)) && (q.st || !(wide && show.has('stations')))) put1(q);
    /* With only a few things on the screen they can be big, even zoomed all the way out. */
    const all = drawn.length + rest.length, r = m > .55 ? 15 : m > .2 || all < 70 ? 12 : m > .09 || all < 160 ? 7 : 4;
    /* Symbols that would sit on top of each other become one, with a number. Whatever belongs to the open card always shows by itself. */
    const first = { hazard: 0, access: 1, stations: 1 }, order = q => q.kind ? first[hooks.group(q)] ?? 2 : 3; rest.sort((a, b) => order(a[2]) - order(b[2])); /* a hazard is never the one hidden */
    const grid = new Map(), near = r > 4 ? r * 1.7 : 0; for (const q of rest) { const a = Math.floor(q[0] / near), b = Math.floor(q[1] / near); let home = null; if (near) for (let i = -1; i < 2 && !home; i++) for (let j = -1; j < 2 && !home; j++) home = (grid.get((a + i) * 1e4 + b + j) || []).find(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < near); if (home) { home[3].push(q[2]); continue; } const mine = [q[0], q[1], q[2], [q[2]]]; if (near) { const k = a * 1e4 + b; grid.has(k) ? grid.get(k).push(mine) : grid.set(k, [mine]); } drawn.unshift(mine); }
    drawn.sort((a, b) => (a[2].st ? 1 : 0) - (b[2].st ? 1 : 0)); for (const [x, y, q, many] of drawn) { if (r === 4 && !q.st && !always.has(q)) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fillStyle = hooks.symbol(q).fill; g.fill(); continue; } mark(q, x, y, q.st ? Math.max(r, 13) : ['water', 'landing'].includes(hooks.group(q)) && !always.has(q) ? Math.max(5, r * .7) : r); /* landing zones and fill sites stay small until one is picked */ if (many && many.length > 1 && r > 10) { const c = r * .62, a = x + r * .95, b = y - r * .95; g.beginPath(); g.arc(a, b, c, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#0b0f12'; g.stroke(); g.font = `700 ${c * (many.length > 9 ? 1.15 : 1.45)}px Barlow,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#0b0f12'; g.fillText(many.length > 99 ? '99' : many.length, a, b + .5); } }
    if (show.has('trails') && m > .35) { const at = []; for (const t of book.trails) { const p = t.r[0], i = (p.length >> 2) * 2, x = sx(p[i]), y = sy(p[i + 1]); if (x < 60 || x > w - 60 || y < 20 || y > h - 20 || at.some(q => Math.hypot(q[0] - x, q[1] - y) < 90 || q[2] === t.t && Math.hypot(q[0] - x, q[1] - y) < 320)) continue; at.push([x, y, t.t]); text(t.t + (t.color ? ` (${t.color})` : ''), x, y - 10, 14, look.trail); } }
    if (extra.ring && extra.ring.area) { g.beginPath(); extra.ring.area.forEach((q, k) => k ? g.lineTo(sx(q.x), sy(q.y)) : g.moveTo(sx(q.x), sy(q.y))); g.closePath(); g.fillStyle = 'rgba(255,154,46,.25)'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#0b0f12'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#ff9a2e'; g.stroke(); }
    if (extra.ring && extra.ring.wide) { g.beginPath(); g.arc(sx(extra.ring.x), sy(extra.ring.y), extra.ring.wide * m, 0, 7); g.lineWidth = 3; g.setLineDash([12, 9]); g.strokeStyle = '#ff9a2e'; g.stroke(); g.setLineDash([]); }
    if (extra.ring) { const x = sx(extra.ring.x), y = sy(extra.ring.y), r = extra.ring.r * m; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = 'rgba(255,75,75,.2)'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#0b0f12'; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = '#ff4b4b'; g.stroke(); }
    if (extra.hose) { const q = extra.hose, stroke = (p, c, l, dash) => { g.beginPath(); p.forEach((k, n) => n ? g.lineTo(sx(k.x), sy(k.y)) : g.moveTo(sx(k.x), sy(k.y))); g.setLineDash(dash || []); g.strokeStyle = c; g.lineWidth = l; g.stroke(); g.setLineDash([]); };
      if (q.path.length) { stroke(q.path, '#0b0f12', 10); stroke(q.path, '#ffd23e', 6); } const hand = [q.engine, q.door]; stroke(hand, '#0b0f12', 9); stroke(hand, '#6db8ff', 5);
      for (const c of q.cross) { const x = sx(c.x), y = sy(c.y); g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = '#ff4b4b'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#0b0f12'; g.stroke(); g.beginPath(); g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5); g.lineWidth = 3.5; g.stroke(); }
      /* every rig gets a dot on its spot and a name beside it. A name moves until it covers no other name or spot. Blue rigs work, white waits. */
      const all = [...q.rigs, ['Door', q.door, 2]].map(([t, p, k]) => ({ t, k, x: sx(p.x), y: sy(p.y) })).filter(r => r.x > -60 && r.y > -60 && r.x < w + 60 && r.y < h + 60), put = []; g.font = '700 16px Barlow,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const r of all) { const W2 = g.measureText(r.t).width / 2 + 8, H2 = 13, tries = []; for (const far of [26, 44, 64, 88]) for (const a of [-90, 90, 0, 180, -45, 45, -135, 135]) { const c = Math.cos(a * Math.PI / 180), n = Math.sin(a * Math.PI / 180); tries.push([r.x + c * (W2 + far - 12), r.y + n * far]); }
        const bad = ([x, y]) => put.some(p => Math.abs(p.x - x) < p.w + W2 + 3 && Math.abs(p.y - y) < H2 * 2 + 3) + all.some(o => Math.abs(o.x - x) < W2 + 9 && Math.abs(o.y - y) < H2 + 9) + (x - W2 < 4 || x + W2 > w - 4 || y < 18), at = tries.find(t => !bad(t)) || tries[0]; put.push({ ...r, x0: r.x, y0: r.y, x: at[0], y: at[1], w: W2 }); }
      for (const p of put) { g.beginPath(); g.moveTo(p.x0, p.y0); g.lineTo(p.x, p.y); g.lineWidth = 5; g.strokeStyle = '#0b0f12'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
      for (const p of put) { const c = p.k === 1 ? '#fff' : p.k ? '#0b0f12' : '#6db8ff'; g.beginPath(); g.arc(p.x0, p.y0, p.k === 2 ? 5 : 8, 0, 7); g.fillStyle = p.k === 2 ? '#fff' : c; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0b0f12'; g.stroke(); g.beginPath(); g.rect(p.x - p.w, p.y - 13, p.w * 2, 26); g.fillStyle = c; g.fill(); g.lineWidth = 2.5; g.strokeStyle = p.k === 2 ? '#fff' : '#0b0f12'; g.stroke(); g.fillStyle = p.k === 2 ? '#fff' : '#0b0f12'; g.fillText(p.t, p.x, p.y + 1); } }
    if (extra.way && extra.way.length > 1) for (const [c, l] of [['#0b0f12', 11], ['#fff', 7], ['#1fa35a', 4]]) { g.beginPath(); extra.way.forEach((q, k) => k ? g.lineTo(sx(q[0]), sy(q[1])) : g.moveTo(sx(q[0]), sy(q[1]))); g.strokeStyle = c; g.lineWidth = l; g.stroke(); }
    if (extra.path && extra.path.length) { const p = extra.path; for (const [c, l] of [['#0b0f12', 9], ['#ffd23e', 5]]) { g.beginPath(); p.forEach((q, k) => k ? g.lineTo(sx(q.x), sy(q.y)) : g.moveTo(sx(q.x), sy(q.y))); g.strokeStyle = c; g.lineWidth = l; g.stroke(); } p.forEach((q, k) => { g.beginPath(); g.arc(sx(q.x), sy(q.y), k && k < p.length - 1 ? 6 : 10, 0, 7); g.fillStyle = '#ffd23e'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0b0f12'; g.stroke(); }); }
    if (me) { const x = sx(me.x), y = sy(me.y); g.beginPath(); g.arc(x, y, Math.max(12, me.far * m), 0, 7); g.fillStyle = 'rgba(64,156,255,.22)'; g.fill(); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = '#409cff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    if (pin) { const x = sx(pin.x), y = sy(pin.y); g.beginPath(); g.arc(x, y, 24, 0, 7); g.lineWidth = 5; g.strokeStyle = '#0b0f12'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#f23b3b'; g.stroke(); if (!drawn.some(q => q[2].st && Math.hypot(q[0] - x, q[1] - y) < 12)) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fillStyle = '#f23b3b'; g.fill(); } }
    /* scale bar, in feet */
    const h0 = h, low = canvas.dataset.low ? +canvas.dataset.low : 0; h -= low; const step = [50, 100, 200, 500, 1000, 2500, 5280, 10560, 26400].find(f => f / PLANS.FEET * m > 60) || 26400, len = step / PLANS.FEET * m; g.strokeStyle = look.name; g.lineWidth = 3; g.beginPath(); g.moveTo(14, h - 20); g.lineTo(14, h - 14); g.lineTo(14 + len, h - 14); g.lineTo(14 + len, h - 20); g.stroke(); text(step < 5280 ? step + ' ft' : step / 5280 + ' mi', 14 + len / 2, h - 28, 14, look.name); h = h0; if (over) { g.save(); g.font = '600 12px Barlow,sans-serif'; g.textAlign = 'right'; g.lineWidth = 3; g.strokeStyle = '#0b0f12'; g.fillStyle = '#fff'; const t = `State photo, ${air.year}`; g.strokeText(t, w - 12, h - low - 12); g.fillText(t, w - 12, h - low - 12); g.restore(); } look = bare;
    lastMs = performance.now() - t0;
  }
  let queued = 0; const soon = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); };
  const limits = () => { z = Math.min(9, Math.max(Math.min(w / ((far[2] - far[0]) * squeeze), h / (far[3] - far[1])) * .9, z)); cx = Math.min(far[2], Math.max(far[0], cx)); cy = Math.min(far[3], Math.max(far[1], cy)); };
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
    const hit = drawn.map(([x, y, q, many]) => [Math.hypot(x - was[0], y - was[1]), q, many]).filter(r => r[0] < 30).sort((a, b) => a[0] - b[0]), [x, y] = back(...was); if (hit.length && hit[0][2] && hit[0][2].length > 1 && z / PLANS.YARD < .7) return zoom(2.4, ...was); /* open up a pile first */ hooks.tap(x, y, hit.map(r => r[1]), z / PLANS.YARD); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 400), e.offsetX, e.offsetY); }, { passive: false });
  new ResizeObserver(fit).observe(canvas);
  return { start: (...b) => { first0 = b; }, go, zoom, draw, fit, pin: p => { pin = p; draw(); }, me: p => { me = p; draw(); }, over: o => { extra = { ...extra, ...o }; draw(); }, layers: s => { show = s; draw(); }, keep: l => { always = new Set(l); draw(); }, air: (a, on) => { if (a) air = a; airOn = on; if (!on) { pics.forEach(p => p.im && p.im.close()); pics.clear(); } draw(); }, sun: on => { look = on ? SUN : NIGHT; draw(); }, state: () => ({ cx, cy, m: z / PLANS.YARD, ms: lastMs, drawn: drawn.length, inside: drawn.reduce((n, q) => n + (q[3] ? q[3].length : 1), 0), pics: [...pics].filter(p => p[1].im).map(p => p[0]), w, h }), spot: (x, y) => [sx(x), sy(y)] };
};
