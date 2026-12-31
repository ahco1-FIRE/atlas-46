/* ATLAS hose math. No screen code here, so the tests can use it too.
   Two jobs: lay 5-inch from a hydrant along the edge of the road, and work out how much handline reaches every part of a building.
   Every number is an estimate and is rounded UP to whole lengths of hose. */
'use strict';
self.HOSE = (() => {
  /* What we carry. 1,000 feet of 5-inch on every engine, from Lt. 4 on 29 December 2026 (it was 800 for a day, as a safe guess). Two engines reach 2,000. The rest is SOG 4(c), December 2018. */
  const CARRY = { supply: 1000, length: 100, lines: [{ feet: 200, name: '200 ft crosslay, 1\u00be inch' }, { feet: 250, name: '250 ft crosslay, 1\u00be inch' }] };
  const FEET = 3.28084, SLACK = 1.1, FLOOR = { house: 25, other: 50 }, PSI = .433; /* slack: hose never lies straight. Each floor up or down takes 25 ft in a house and 50 ft in any other building (Hall, Firehouse, Engine Essentials: The Lost Art of Estimating the Stretch). .433 psi for each foot of height. */
  /* Three sizes of road. half: from the center line to where the hose lies, in meters. toll: how much farther to go before crossing it is worth it: 200 ft for a side street, 300 for a main or county road, 650 for a highway. */
  const SIZE = { side: { half: 3.9, toll: 61 }, main: { half: 5, toll: 92 }, highway: { half: 6.5, toll: 200 }, closed: { half: 9, toll: 1e9 } };
  const sizeOf = (c, n) => c < 2 ? SIZE.closed : c > 2 ? SIZE.side : /HIGHWAY|\b(US|NJ|RT) \d|ROUTE (22|31|78|202|173|12)\b/i.test(n) ? SIZE.highway : SIZE.main; /* interstates and ramps: hose never goes there */
  const HAND = 38; /* meters, about 125 ft: the longest pull off the road that still counts as laying in */
  const up = (f, by) => Math.ceil(f / by - 1e-9) * by;

  function open(book, M) {
    const { D } = book, KX = book.squeeze * PLANS.YARD, KY = PLANS.YARD, to = (x, y) => [x * KX, y * KY], back = p => ({ x: p[0] / KX, y: p[1] / KY });
    /* ---- the roads, cut wherever two of them meet ---- */
    const segs = [], ends = new Set(), id = (x, y) => x + ',' + y;
    const raw = M.roads.map(([c, k, s, way = 0, tons = 0, up = 0]) => ({ c, n: M.names[k], p: book.chain(s), way, tons, up /* which level each end is on: a road over a bridge does not meet the road under it */ })).filter(r => r.p.length > 3);
    for (const r of raw) { ends.add(id(r.p[0], r.p[1])); ends.add(id(r.p[r.p.length - 2], r.p[r.p.length - 1])); }
    for (const r of raw) { let from = 0; for (let i = 2; i < r.p.length; i += 2) if (i === r.p.length - 2 || ends.has(id(r.p[i], r.p[i + 1]))) { const q = r.p.slice(from, i + 2), s = q.length > 2 && cut(r, q); if (s) { if (!from && r.up >> 2) s.a += '^' + (r.up >> 2); if (i === r.p.length - 2 && r.up & 3) s.b += '^' + (r.up & 3); segs.push(s); } from = i; } }
    function cut(r, q) { const p = []; for (let i = 0; i < q.length; i += 2) p.push(to(q[i], q[i + 1])); const at = [0]; for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { c: r.c, way: r.way /* 1: one way, from its first point to its last. -1: the other way */, tons: r.tons /* a posted bridge */, ...sizeOf(r.c, r.n), n: r.n === 'Unnamed Segment' ? '' : r.n, key: PLANS.norm(r.n), p, at, long: at[at.length - 1], a: id(q[0], q[1]), b: id(q[q.length - 2], q[q.length - 1]) }; }
    /* Around each corner, the roads in order. Between two neighbors there is one curb corner. */
    const nodes = new Map(); segs.forEach((s, k) => { if (s.a === s.b && s.long < 1) return; for (const [n, e] of [[s.a, 0], [s.b, 1]]) { const p = e ? s.p[s.p.length - 1] : s.p[0], q = e ? s.p[s.p.length - 2] : s.p[1]; if (!nodes.has(n)) nodes.set(n, []); nodes.get(n).push({ k, e, turn: Math.atan2(q[1] - p[1], q[0] - p[0]) }); } });
    nodes.forEach(l => l.sort((a, b) => a.turn - b.turn));
    /* ---- squares, so only what is close is looked at ---- */
    const BOX = 120, bin = new Map(), bput = (m, x0, y0, x1, y1, v) => { for (let a = Math.floor(x0 / BOX); a <= Math.floor(x1 / BOX); a++) for (let b = Math.floor(y0 / BOX); b <= Math.floor(y1 / BOX); b++) { const k = a * 1e4 + b; m.has(k) ? m.get(k).push(v) : m.set(k, [v]); } };
    segs.forEach((s, k) => { for (let i = 1; i < s.p.length; i++) { const [a, b] = [s.p[i - 1], s.p[i]]; bput(bin, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), k * 1000 + i); } });
    const near = (m, x, y, r) => { const o = new Set(); for (let a = Math.floor((x - r) / BOX); a <= Math.floor((x + r) / BOX); a++) for (let b = Math.floor((y - r) / BOX); b <= Math.floor((y + r) / BOX); b++) for (const v of m.get(a * 1e4 + b) || []) o.add(v); return o; };
    const shapes = [], roofs = new Map(); let built = false;
    function roofsReady() { if (built) return; built = true; M.buildings.forEach(s => { const c = book.chain(s), p = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < c.length; i += 2) { const q = to(c[i], c[i + 1]); p.push(q); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } bput(roofs, x0, y0, x1, y1, shapes.push(p) - 1); }); }
    /* The closest point on a line from a to b. */
    const drop = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), px = a[0] + t * dx, py = a[1] + t * dy; return { d: Math.hypot(x - px, y - py), t, x: px, y: py, side: dx * (y - a[1]) - dy * (x - a[0]) >= 0 ? 0 : 1 }; }; /* side 0 is the left of the line, 1 the right */
    const cuts = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
    /* Does a straight line cross a road, or a building? */
    const roadsHit = (a, b, not) => { const o = new Set(); for (const v of near(bin, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) / 2 + 5)) { const k = Math.floor(v / 1000), i = v % 1000; if (k !== not && cuts(a, b, segs[k].p[i - 1], segs[k].p[i])) o.add(k); } return o; };
    const roofHit = (a, b) => { roofsReady(); for (const k of near(roofs, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) / 2 + 5)) { const p = shapes[k]; for (let i = 0; i < p.length; i++) if (cuts(a, b, p[i], p[(i + 1) % p.length])) return true; } return false; };
    /* A short pull across open ground: straight if it can be, or around the corners of the buildings in between. Never over a road. */
    function pull(a, b, most) {
      const line = [a, b], len = p => { let m = 0; for (let i = 1; i < p.length; i++) m += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return m; }; if (len(line) > most || roadsHit(a, b).size) return null; if (!roofHit(a, b)) return { m: len(line), path: line };
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dots = [a, b]; for (const k of near(roofs, mx, my, len(line) / 2 + 25)) { const p = shapes[k], cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length; for (const q of p) { const d = Math.hypot(q[0] - cx, q[1] - cy) || 1; dots.push([q[0] + (q[0] - cx) / d * 2, q[1] + (q[1] - cy) / d * 2]); } }
      /* shortest way around: the most promising step is looked at first, and a step is only checked against roofs and roads when its turn comes */
      const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), use = dots.filter((q, i) => i < 2 || gap(a, q) + gap(q, b) <= most), from = [], done = new Set(), queue = [[gap(a, b), 0, 0, -1]]; let end = 0;
      while (queue.length) { let n = 0; for (let k = 1; k < queue.length; k++) if (queue[k][0] < queue[n][0]) n = k; const [, c, i, p] = queue[n]; queue[n] = queue[queue.length - 1]; queue.pop(); if (done.has(i) || p >= 0 && (roofHit(use[p], use[i]) || roadsHit(use[p], use[i]).size)) continue; done.add(i); if (p >= 0) from[i] = p; if (i === 1) { end = c; break; } for (let k = 1; k < use.length; k++) if (!done.has(k)) { const t = c + gap(use[i], use[k]), f = t + gap(use[k], b); if (f <= most) queue.push([f, t, k, i]); } }
      if (!end) return null;
      const path = [use[1]]; for (let i = from[1]; i !== undefined; i = from[i]) path.unshift(use[i]); return { m: end, path };
    }
    /* The roads a spot can be reached from: the closest one, and any other about as close, like a hydrant on a corner. */
    function curbs(x, y, { far = 400, key = '', spread = 12, loose = false } = {}) {
      const best = new Map(); for (let r = 60; r <= far; r *= 2.6) { for (const v of near(bin, x, y, r)) { const k = Math.floor(v / 1000), i = v % 1000, s = segs[k]; if (s.c < 2 || s.tons && !loose || key && s.key !== key) continue; /* no rig is ever put on a posted bridge */ const q = drop(x, y, s.p[i - 1], s.p[i]); if (q.d <= far && (!best.has(k) || best.get(k).d > q.d)) best.set(k, { ...q, k, i, at: s.at[i - 1] + q.t * (s.at[i] - s.at[i - 1]) }); } if (best.size && Math.min(...[...best.values()].map(q => q.d)) <= r) break; }
      const l = [...best.values()].sort((a, b) => a.d - b.d); return l.filter((q, n) => !n || q.d < l[0].d + spread && !roadsHit([x, y], [q.x, q.y], q.k).size).slice(0, 4);
    }
    const leg = q => Math.max(0, q.d - segs[q.k].half);

    /* ---- the walk: every curb corner is a stop. Going along a curb costs its length. Crossing a road costs its width, plus a toll that makes it a last resort. ---- */
    /* The circle at the end of a court. Hose goes straight over it: there is nobody past it to keep it open for. */
    const rings = new Map(), ring = k => { if (!rings.has(k)) { const w = streets(), c = w.part(segs[k].a); rings.set(k, !w.cutoff[k] && c !== w.main && !!w.out.get(c) && w.long[c] <= 400); } return rings.get(k); }, tollOf = k => ring(k) ? 0 : segs[k].toll;
    const spot = (n, w) => n + '#' + w, wedge = (n, k, e, side) => { const l = nodes.get(n), i = l.findIndex(r => r.k === k && r.e === e); /* corner i sits between road i and the next one, going left around */ return e === 0 ? side === 0 ? i : (i - 1 + l.length) % l.length : side === 1 ? i : (i - 1 + l.length) % l.length; };
    /* From one spot on a curb to many. Each start and goal is {k, at, side, extra}. */
    function walk(starts, goals, most) {
      const cost = new Map(), from = new Map(), heap = [], done = new Set(), out = goals.map(() => null), hold = goals.map(() => 1e9);
      const push = (c, s, m, f) => { if (c > most * 3 || (cost.get(s) ?? 1e18) <= c) return; cost.set(s, c); from.set(s, { m, ...f }); let i = heap.push([c, s]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
      const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let a = 2 * i + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[i][0] <= heap[a][0]) break; [heap[a], heap[i]] = [heap[i], heap[a]]; i = a; } } return t; };
      const byRoad = new Map(); goals.forEach((g, n) => g.forEach(q => { if (!byRoad.has(q.k)) byRoad.set(q.k, []); byRoad.get(q.k).push({ ...q, n }); }));
      /* moving along a road from distance a, on one side, to any goal on it, or to its ends */
      const along = (c, m, k, a, side, prev) => {
        const s = segs[k], w = s.half * 2;
        for (const q of byRoad.get(k) || []) { const go = Math.abs(q.at - a), over = q.side !== side, t = c + go + leg(q) + (over ? w + tollOf(k) : 0); if (t < hold[q.n]) { hold[q.n] = t; out[q.n] = { m: m + go + leg(q) + (over ? w : 0), prev, k, a, side, q, over }; } }
        for (const e of [0, 1]) { const n = e ? s.b : s.a, go = e ? s.long - a : a; push(c + go, spot(n, wedge(n, k, e, side)), m + go, { prev, k, a, z: e ? s.long : 0, side }); }
      };
      starts.forEach(q => { const c = leg(q), w = segs[q.k].half * 2; along(c, c, q.k, q.at, q.side, { start: q }); along(c + w + tollOf(q.k), c + w, q.k, q.at, 1 - q.side, { start: q, over: true }); });
      while (heap.length) {
        const [c, s] = pop(); if (done.has(s)) continue; done.add(s); if (c > Math.max(...hold)) break; const [n, i] = [s.slice(0, s.lastIndexOf('#')), +s.slice(s.lastIndexOf('#') + 1)], l = nodes.get(n), m = from.get(s).m; if (l.length === 1) continue; /* the end of a street: nobody lays hose around it to get to the other side */
        /* leave along either road that touches this corner */
        for (const [r, first] of [[l[i], true], [l[(i + 1) % l.length], false]]) { const q = segs[r.k]; if (q.c < 2) continue; along(c, m, r.k, r.e ? q.long : 0, r.e === 0 ? first ? 0 : 1 : first ? 1 : 0, { at: s }); }
        /* or cross one of those two roads to the next corner */
        if (l.length > 1) for (const [r, to] of [[l[i], (i - 1 + l.length) % l.length], [l[(i + 1) % l.length], (i + 1) % l.length]]) { const q = segs[r.k]; push(c + tollOf(r.k) + q.half * 2, spot(n, to), m + q.half * 2, { prev: { at: s }, cross: r.k, node: n }); }
      }
      return out.map(o => o && trail(o, from));
    }
    /* A piece of one curb, moved off the center line. */
    function curb(k, a, b, side) {
      const s = segs[k], o = [], put = d => { let i = 1; while (i < s.p.length - 1 && s.at[i] < d) i++; const u = s.p[i - 1], v = s.p[i], g = s.at[i] - s.at[i - 1] || 1, t = (d - s.at[i - 1]) / g, dx = (v[0] - u[0]) / g, dy = (v[1] - u[1]) / g, w = s.half * (side ? -1 : 1); o.push([u[0] + t * (v[0] - u[0]) - dy * w, u[1] + t * (v[1] - u[1]) + dx * w]); };
      const lo = Math.min(a, b), hi = Math.max(a, b); put(lo + Math.min(s.half, (hi - lo) / 2) * (lo < 1 ? 1 : 0)); for (let i = 1; i < s.p.length - 1; i++) if (s.at[i] > lo + 1 && s.at[i] < hi - 1) put(s.at[i]); put(hi - Math.min(s.half, (hi - lo) / 2) * (hi > s.long - 1 ? 1 : 0)); return a <= b ? o : o.reverse();
    }
    function trail(o, from) {
      let first = null; const lead = (a, b) => { first = b > a ? 1 : 0; }, parts = [], cross = [], say = k => ({ n: segs[k].n, c: segs[k].c }), last = curb(o.k, o.a, o.q.at, o.side); if (o.over) { const z = curb(o.k, o.q.at, o.q.at, 1 - o.side); if (!ring(o.k)) cross.push({ ...say(o.k), at: mid(last[last.length - 1], z[0]) }); last.push(z[0]); } parts.push(last);
      let p = o.prev; lead(o.a, o.q.at); for (let guard = 0; p && !p.start && guard < 5000; guard++) { const f = from.get(p.at); if (f.cross != null) { const c = nodes.get(f.node).find(r => r.k === f.cross), s = segs[f.cross], a = Math.min(s.half * 1.6, s.long / 2), d = c.e ? s.long - a : a, l = curb(f.cross, d, d, 0)[0], r = curb(f.cross, d, d, 1)[0]; if (!ring(f.cross)) cross.push({ ...say(f.cross), at: mid(l, r) }); } else { parts.push(curb(f.k, f.a, f.z, f.side)); lead(f.a, f.z); } p = f.prev; }
      if (p.start && p.over && !ring(p.start.k)) cross.push({ ...say(p.start.k), at: [p.start.x, p.start.y] });
      return { m: o.m, path: parts.reverse().flat(), cross: cross.reverse(), start: p.start, end: o.q, from: { k: p.start.k, way: first } };
    }
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

    /* ---- the building: which one, how big, and where its front is ---- */
    const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
    const edge = (p, x, y) => { let b = null; for (let i = 0; i < p.length; i++) { const q = drop(x, y, p[i], p[(i + 1) % p.length]); if (!b || q.d < b.d) b = { ...q, i }; } return b; };
    function building(x, y) { roofsReady(); let best = -1, b = 40; for (const k of near(roofs, x, y, 60)) { const d = inside(shapes[k], x, y) ? 0 : edge(shapes[k], x, y).d; if (d < b) { b = d; best = k; } } return best; }
    /* The box around a building, turned the way its longest wall runs. */
    function box(p) { let best = null; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length], a = Math.atan2(q[1] - p[i][1], q[0] - p[i][0]), c = Math.cos(a), s = Math.sin(a), u = p.map(r => r[0] * c + r[1] * s), v = p.map(r => r[1] * c - r[0] * s), w = Math.max(...u) - Math.min(...u), h = Math.max(...v) - Math.min(...v); if (!best || w * h < best.w * best.h) best = { w, h, a }; } return best; }
    /* Townhouses and condos: several addresses under one roof. Each gets its own slice of the building, as wide as the space between neighbors. */
    let spots = null; const slices = new Map();
    function slice(k) {
      if (slices.has(k)) return slices.get(k); if (!spots) { spots = new Map(); for (let j = 0; j < book.N; j++) { const p = to(D.places.x[j], D.places.y[j]); bput(spots, p[0], p[1], p[0], p[1], p); } }
      const p = shapes[k], X = p.map(q => q[0]), Y = p.map(q => q[1]), cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2, seen = new Map(); for (const q of near(spots, cx, cy, Math.hypot(Math.max(...X) - cx, Math.max(...Y) - cy) + 4)) if (inside(p, q[0], q[1]) || edge(p, q[0], q[1]).d < 2) seen.set(Math.round(q[0]) + '_' + Math.round(q[1]), q);
      const l = [...seen.values()]; let out = null; if (l.length > 1) { const b = box(p), c = Math.cos(b.a), s = Math.sin(b.a), t = l.map(q => b.w >= b.h ? q[0] * c + q[1] * s : q[1] * c - q[0] * s).sort((x, y) => x - y), gaps = t.slice(1).map((v, i) => v - t[i]).filter(v => v > 3).sort((x, y) => x - y), long = Math.max(b.w, b.h); out = { n: l.length, wide: Math.max(6.1, Math.min(long / 2 + 3, gaps.length ? gaps[gaps.length >> 1] : long / 2)), deep: Math.min(b.w, b.h) }; }
      slices.set(k, out); return out;
    }
    /* Where the engine stops and where the front door most likely is. Both can be moved by hand. */
    function front(j, x, y) {
      if (j >= 0) { x = D.places.x[j]; y = D.places.y[j]; } const [X, Y] = to(x, y), k = building(X, Y), shape = k >= 0 ? shapes[k] : null, street = j >= 0 ? book.names[D.places.s[j]] : '';
      const own = shape && j >= 0 ? slice(k) : null, c = own ? inside(shape, X, Y) ? [X, Y] : (e => [e.x + (e.x - X) * .5, e.y + (e.y - Y) * .5])(edge(shape, X, Y)) : shape ? shape.reduce((a, q) => [a[0] + q[0] / shape.length, a[1] + q[1] / shape.length], [0, 0]) : [X, Y];
      let q = street && curbs(...c, { key: street, spread: 0, far: 500 })[0]; const any = curbs(...c, { spread: 0, far: 500 })[0]; if (!q || any && q.d > any.d * 3 + 60) q = any; /* D.drives: where the driveway meets the road and how long it is, for buildings set far back. A straight line there comes up short. */ const lane5 = j >= 0 && (D.drives || {})[j], mouth = lane5 && curbs(...to(lane5[0], lane5[1]), { spread: 0, far: 60 })[0]; if (mouth) q = mouth;
      if (!q) return null; /* on a corner, the front faces the street in the address */
      let door = [X, Y]; if (shape) { let b = 1e9; for (let i = 0; i < shape.length; i++) { const u = shape[i], v = shape[(i + 1) % shape.length], den = (q.x - c[0]) * (v[1] - u[1]) - (q.y - c[1]) * (v[0] - u[0]); if (!den) continue; const t = ((u[0] - c[0]) * (v[1] - u[1]) - (u[1] - c[1]) * (v[0] - u[0])) / den, w = ((u[0] - c[0]) * (q.y - c[1]) - (u[1] - c[1]) * (q.x - c[0])) / den; if (t > 0 && w >= 0 && w <= 1) { const d = [c[0] + t * (q.x - c[0]), c[1] + t * (q.y - c[1])], far = Math.hypot(d[0] - q.x, d[1] - q.y); if (far < b) { b = far; door = d; } } } }
      const s = segs[q.k], engine = curb(q.k, q.at, q.at, q.side)[0]; /* What this estimate cannot be sure of. The screens say so instead of giving a number that looks certain. */
      const gap = !shape ? 0 : inside(shape, X, Y) ? 0 : edge(shape, X, Y).d, area = shape ? Math.abs(shape.reduce((a, u, i) => { const v = shape[(i + 1) % shape.length]; return a + u[0] * v[1] - v[0] * u[1]; }, 0)) / 2 : 0, off = Math.hypot(engine[0] - door[0], engine[1] - door[1]);
      const doubt = !shape ? 'none' : gap > 9.2 || area < 65 && !own ? 'building' : '', lost = !mouth && !!street && s.key !== street && (off > 90 || !shape), drive = mouth ? Math.max(off, lane5[2] / FEET) : 0;
      return { engine: back(engine), door: back(door), road: s.n, roof: k, own, doubt, lost, drive, on: { k: q.k, at: q.at, side: q.side } };
    }
    /* Handline: from the engine to the door, then everywhere inside. Two answers for each spot.
       feet: walking the walls from the front door to the farthest corner. safe: the published rule, length plus width of the building, which also covers a door at the far end.
       A line that is short by the first is short. One that is short only by the second is a close call. Lengths to add always come from the second. */
    function inner(f, stories) {
      roofsReady();
      const e = to(f.engine.x, f.engine.y), d = to(f.door.x, f.door.y), shape = f.roof >= 0 ? shapes[f.roof] : null, b = f.own ? { w: f.own.wide, h: f.own.deep } : shape && box(shape), size = b ? [b.w * FEET, b.h * FEET].map(Math.round).sort((x, y) => y - x) : null;
      let far = 0; if (f.own) far = f.own.wide / 2 + f.own.deep; else if (b) { const c = Math.cos(b.a), s = Math.sin(b.a); for (const q of shape) { const x = q[0] - d[0], y = q[1] - d[1]; far = Math.max(far, Math.abs(x * c + y * s) + Math.abs(y * c - x * s)); } }
      const set = Math.max(Math.hypot(e[0] - d[0], e[1] - d[1]), f.inside || f.moved ? 0 : f.drive || 0) * FEET, out = set * SLACK, most = size ? size[0] + size[1] : 100, walkIn = size ? Math.min(most, far * FEET * SLACK) : 80, n = Math.max(1, Math.min(12, Math.ceil(stories || 2))), up1 = f.house ? FLOOR.house : FLOOR.other, rows = [];
      const add = (name, up2, levels, kind) => { const feet = Math.ceil(out + (kind === 'door' ? 0 : walkIn) + up2), safe = Math.ceil(out + (kind === 'door' ? 0 : most) + up2); rows.push({ name, feet, safe, hose: up(safe, 50), levels, kind }); };
      add('To the front door', 0, 0, 'door'); add('First floor, farthest room', 0, 0, 'room'); if (n === 2) add('Second floor', up1, 1, 'room'); if (n > 2) add(`Top floor (${n})`, up1 * (n - 1), n - 1, 'room'); add('Basement', up1, -1, 'room'); add('Attic', up1 * n, n, 'attic');
      const line = CARRY.lines[CARRY.lines.length - 1].feet, more = r => Math.ceil((r.safe - line) / 50 - 1e-9), worst = l => l.reduce((a, r) => r.safe > a.safe ? r : a), room = worst(rows.filter(r => r.kind === 'room')), attic = rows.find(r => r.kind === 'attic'), short = r => r.feet > line, near = r => !short(r) && r.safe > line;
      return { set: Math.round(set), size, rise: up1, units: f.own ? f.own.n : 0, rows, stories: n, line, add: short(room) ? more(room) : 0, close: near(room), attic: short(attic) && !short(room) ? more(attic) : 0, best: CARRY.lines.find(l => l.feet >= room.safe) || CARRY.lines[CARRY.lines.length - 1] };
    }

    /* ---- streets with one way in ---- */
    /* A bridge here is a street that nothing goes around: close it and everything past it is cut off. Found once, for the whole map. */
    let web = null;
    function streets() {
      if (web) return web; const ids = [...nodes.keys()], num = new Map(ids.map((n, i) => [n, i])), low = new Int32Array(ids.length), at = new Int32Array(ids.length).fill(-1), cutoff = new Uint8Array(segs.length); let t = 0;
      for (let s = 0; s < ids.length; s++) { if (at[s] >= 0) continue; at[s] = low[s] = t++; const st = [[s, -1, 0]]; while (st.length) { const z = st[st.length - 1], [v, via] = z, l = nodes.get(ids[v]); if (z[2] < l.length) { const { k } = l[z[2]++]; if (k === via || segs[k].a === segs[k].b) continue; const u = num.get(segs[k].a === ids[v] ? segs[k].b : segs[k].a); if (at[u] >= 0) low[v] = Math.min(low[v], at[u]); else { at[u] = low[u] = t++; st.push([u, k, 0]); } } else { st.pop(); if (st.length) { const p = st[st.length - 1][0]; low[p] = Math.min(low[p], low[v]); if (low[v] > at[p]) cutoff[via] = 1; } } } }
      /* pieces that hang together without a bridge */
      const part = new Int32Array(ids.length).fill(-1), long = [], count = []; for (let s = 0; s < ids.length; s++) { if (part[s] >= 0) continue; const c = long.length, st = [s]; part[s] = c; long.push(0); count.push(0); while (st.length) { const v = st.pop(); count[c]++; for (const { k } of nodes.get(ids[v])) { if (cutoff[k]) continue; long[c] += segs[k].long / 2; const u = num.get(segs[k].a === ids[v] ? segs[k].b : segs[k].a); if (part[u] < 0) { part[u] = c; st.push(u); } } } }
      const main = count.indexOf(count.reduce((a, b) => Math.max(a, b), 0)), out = new Map([[main, null]]), by = new Map(); segs.forEach((q, k) => { if (!cutoff[k]) return; for (const n of [q.a, q.b]) { const c = part[num.get(n)]; by.has(c) ? by.get(c).push(k) : by.set(c, [k]); } });
      const st = [main]; while (st.length) { const c = st.shift(); for (const k of by.get(c) || []) { const [a, b] = [segs[k].a, segs[k].b], pa = part[num.get(a)], pb = part[num.get(b)], o = pa === c ? pb : pa; if (!out.has(o)) { out.set(o, { k, near: pa === c ? a : b, far: pa === c ? b : a }); st.push(o); } } }
      return web = { cutoff, part: n => part[num.get(n)], long, main, out };
    }
    const endOf = (k, n) => segs[k].a === n ? 0 : 1, otherEnd = (k, n) => segs[k].a === n ? segs[k].b : segs[k].a, place = n => { const r = nodes.get(n)[0], p = segs[r.k].p; return r.e ? p[p.length - 1] : p[0]; };
    /* Is this spot on a street with one way in? If so: where that street starts, what it comes off, and how far back it is. */
    function dead(k, at) {
      const w = streets(), s = segs[k], home = s.key; let e, m;
      if (w.cutoff[k]) { const pa = w.part(s.a), pb = w.part(s.b), o = [w.out.get(pa), w.out.get(pb)]; e = o[0] && o[0].k === k ? o[0] : o[1] && o[1].k === k ? o[1] : null; if (!e) return null; m = e.near === s.a ? at : s.long - at; }
      else { const c = w.part(s.a); if (c === w.main || !w.out.get(c) || w.long[c] > 400) return null; e = w.out.get(c); m = Math.hypot(place(e.far)[0] - curbPoint(k, at)[0], place(e.far)[1] - curbPoint(k, at)[1]) + segs[e.k].long; } /* on the circle at the end of a court */
      let best = null, bare = null; /* bare: it only comes off roads with no name on the map */ for (let guard = 0; guard < 60; guard++) {
        const l = nodes.get(e.near).filter(r => r.k !== e.k), next = w.out.get(w.part(e.near)), names = l.map(r => segs[r.k]).filter(q => q.key && q.n && q.key !== segs[e.k].key), onward = next && next.far === e.near && next.k !== e.k ? segs[next.k] : null, turn = names.length > 0;
        if (turn && (!best || m < 300)) { const o = onward && onward.n && onward.key !== home ? onward : names.sort((a, b) => a.c - b.c || names.filter(q => q.key === b.key).length - names.filter(q => q.key === a.key).length)[0]; best = { node: e.near, m, off: o.n, street: segs[e.k].n || s.n, again: !!next }; if (!onward || onward.key !== home) break; }
        if (!bare && !turn && (l.length > 1 || !next)) bare = { node: e.near, m, off: '', street: segs[e.k].n || s.n, again: !!next };
        if (!next || next.k === e.k || best && m > 300) break; if (next.far !== e.near) { if (w.long[w.part(e.near)] > 400 || best) break; m += w.long[w.part(e.near)] / 2; } m += segs[next.k].long; e = next;
      }
      best ||= bare; return best && { ...best, m: Math.round(best.m), spot: back(place(best.node)) };
    }
    function curbPoint(k, at) { const s = segs[k]; let i = 1; while (i < s.p.length - 1 && s.at[i] < at) i++; const u = s.p[i - 1], v = s.p[i], t = Math.max(0, Math.min(1, (at - s.at[i - 1]) / (s.at[i] - s.at[i - 1] || 1))); return [u[0] + t * (v[0] - u[0]), u[1] + t * (v[1] - u[1])]; }
    /* Drive along the road from a spot: which way (0 toward its start, 1 toward its end) and how far. Goes straight through corners. corner: stop at the first one. */
    function drive(k, at, way, far, corner) {
      let gone = 0; for (let guard = 0; guard < 40; guard++) {
        const s = segs[k], left = way ? s.long - at : at; if (!corner && gone + left >= far) return { k, at: way ? at + far - gone : at - far + gone, way, gone: far }; gone += left; const n = way ? s.b : s.a, l = nodes.get(n).filter(r => r.k !== k && !segs[r.k].tons), named = new Set(l.filter(r => !streets().cutoff[r.k] && segs[r.k].c >= 2).map(r => segs[r.k]).filter(q => q.n).map(q => q.key)); at = way ? s.long : 0;
        if (corner && [...named].some(q => q !== s.key)) return { k, at, way, gone, node: n }; if (!l.length || gone > 1200) return { k, at, way, gone, end: true };
        const p = place(n), a = curbPoint(k, way ? Math.max(0, s.long - 8) : Math.min(s.long, 8)), d = [p[0] - a[0], p[1] - a[1]], straight = r => { const q = curbPoint(r.k, r.e ? Math.max(0, segs[r.k].long - 8) : Math.min(segs[r.k].long, 8)); return ((q[0] - p[0]) * d[0] + (q[1] - p[1]) * d[1]) / (Math.hypot(...d) * Math.hypot(q[0] - p[0], q[1] - p[1]) || 1) + (segs[r.k].key === s.key ? 1 : 0); };
        const r = l.filter(q => segs[q.k].c >= 2).sort((x, y) => straight(y) - straight(x))[0]; if (!r || straight(r) < .3) return { k, at, way, gone, end: true }; k = r.k; way = r.e ? 0 : 1; at = r.e ? segs[k].long : 0;
      }
      return { k, at, way, gone };
    }
    const HIGHWAY = /^(us|state|nj) (highway|hwy|route)|^interstate/i, lane = (d, side) => back(curb(d.k, d.at, d.at, side)[0]);
    /* Rivers, ponds, streams and railroad tracks: nobody works a building from the far side of one. */
    let wet = null; const WET = 200, barrier = (a, b) => {
      if (!wet) { wet = new Map(); const put3 = s => { const c = book.chain(s), q = []; for (let i = 0; i < c.length; i += 2) q.push(to(c[i], c[i + 1])); for (let i = 1; i < q.length; i++) for (let u = Math.floor(Math.min(q[i - 1][0], q[i][0]) / WET); u <= Math.floor(Math.max(q[i - 1][0], q[i][0]) / WET); u++) for (let v = Math.floor(Math.min(q[i - 1][1], q[i][1]) / WET); v <= Math.floor(Math.max(q[i - 1][1], q[i][1]) / WET); v++) { const k = u + '_' + v; wet.has(k) ? wet.get(k).push([q[i - 1], q[i]]) : wet.set(k, [[q[i - 1], q[i]]]); } }; for (const l of [M.water, M.streams, M.rail]) (l || []).forEach(s => { const z = typeof s[0] === 'number' ? s : s.find(Array.isArray); if (z && z.length > 3) put3(z); }); (D.ponds || []).forEach(q => (q[2] || []).forEach(z => z.length > 3 && put3(z))); }
      for (let u = Math.floor(Math.min(a[0], b[0]) / WET); u <= Math.floor(Math.max(a[0], b[0]) / WET); u++) for (let v = Math.floor(Math.min(a[1], b[1]) / WET); v <= Math.floor(Math.max(a[1], b[1]) / WET); v++) for (const [c, d] of wet.get(u + '_' + v) || []) if (cuts(a, b, c, d)) return true; return false;
    };
    /* Side C: a street behind the building that a rig could work from. It must be straight out the back, within 200 ft, with no other building in between. */
    function rear(f) {
      if (f.roof < 0) return null; const p = shapes[f.roof], c = f.own ? to(f.door.x, f.door.y) : p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]), e = curbPoint(f.on.k, f.on.at), l = Math.hypot(c[0] - e[0], c[1] - e[1]) || 1, n = [(c[0] - e[0]) / l, (c[1] - e[1]) / l], out = Math.max(...p.map(q => (q[0] - c[0]) * n[0] + (q[1] - c[1]) * n[1])) + 1, b = [c[0] + n[0] * out, c[1] + n[1] * out]; let best = null;
      for (const v of near(bin, b[0], b[1], 75)) { const k = Math.floor(v / 1000), i = v % 1000, s = segs[k]; if (s.c < 2 || k === f.on.k || HIGHWAY.test(s.n || '') || s.tons || s.key && s.key === segs[f.on.k].key) continue; /* not off a highway */ const q = drop(b[0], b[1], s.p[i - 1], s.p[i]), d = Math.hypot(q.x - c[0], q.y - c[1]); if (q.d > 61 || best && best.d <= q.d || ((q.x - c[0]) * n[0] + (q.y - c[1]) * n[1]) / (d || 1) < .8) continue; best = { ...q, k, at: s.at[i - 1] + q.t * (s.at[i] - s.at[i - 1]) }; }
      if (!best || roofHit(b, [best.x, best.y]) || barrier(b, [best.x, best.y])) return null; const s = segs[best.k], two = [0, 1].map(z => curb(best.k, best.at, best.at, z)[0]).sort((g, h) => Math.hypot(g[0] - b[0], g[1] - b[1]) - Math.hypot(h[0] - b[0], h[1] - b[1]));
      return { spot: back(two[0]), street: s.n, feet: Math.round(best.d * FEET / 10) * 10, k: best.k, at: best.at };
    }
    /* Where the rigs go, by our own SOG 3(c) and 5(b) and NHFA (North Hunterdon Fire Alliance) best practices 100.03 and 100.04: the first engine just past the building, the tower in front of it, the second engine at the hydrant, and everything else staged out of the way with a lane kept open.
       home: the station, used for which way rigs arrive when there is no hydrant to say. tight: how many feet wide this street is, if it is narrow. */
    const kept = new Map();
    function plan(j, x, y, hydrants, { home = null, tight = null, use = null } = {}) {
      const id2 = j >= 0 ? j : x + '_' + y; if (kept.has(id2)) return copy(kept.get(id2)); const f = front(j, x, y); if (!f) return null;
      const { k, at, side } = f.on, s = segs[k], d = dead(k, at), first = supply(f.engine, f.door, hydrants, { want: 1 })[0]; let way = s.way ? s.way === 1 ? 0 : 1 : null; /* the way back out, the way the rigs came. On a one-way street that is always against the arrows */
      if (d && way == null) { const o = streets().out, w = streets(); const e = w.cutoff[k] ? [o.get(w.part(s.a)), o.get(w.part(s.b))].find(q => q && q.k === k) : null; if (e) way = e.near === s.a ? 0 : 1; }
      if (way == null && first && first.from && first.from.k === k) way = first.from.way; if (way == null) { const h = first ? to(first.h.x, first.h.y) : home && to(home.x, home.y), g = z => { const q = curbPoint(...(r => [r.k, r.at])(drive(k, at, z, 60))); return h ? Math.hypot(q[0] - h[0], q[1] - h[1]) : z; }; way = g(0) <= g(1) ? 0 : 1; }
      const shape = f.roof >= 0 ? shapes[f.roof] : null, a = curbPoint(k, Math.max(0, at - 5)), b = curbPoint(k, Math.min(s.long, at + 5)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = shape ? shape.map(q => (q[0] * (b[0] - a[0]) + q[1] * (b[1] - a[1])) / l) : [0], wide = f.own ? f.own.wide : Math.max(...u) - Math.min(...u), past = Math.max(14, Math.min(30, wide / 2 + 5)); /* at least 45 ft: half a tower ladder, a gap, and half an engine */
      const e = drive(k, at, 1 - way, past); f.tower = f.engine; f.short = e.gone < past - 1; f.engine = lane(e, e.k === k ? side : flip(k, 1 - way, e, side));
      f.dead = d; f.rear = rear(f);
      /* A house: the tax record says so, or there is no record and the building is the size of one, or it is one of a short row of townhouses. Anything else, or any doubt, gets the bigger number. */
      const kind = use && use(j), roofArea = shape ? (z => z.w * z.h * FEET * FEET)(box(shape)) : 0; f.house = kind ? /^Home/.test(kind) && !(f.own && f.own.n > 12) : f.own ? f.own.n <= 12 : !!shape && roofArea <= 6000;
      const width = tight ? tight(s.n, j) : null; f.width = width || null;
      f.one = !!s.way; const lane1 = s.way && !HIGHWAY.test(s.n || ''); /* a divided highway is one way too, but it has lanes to spare */ f.hold = d ? 'dead' : lane1 ? 'one' : width ? 'tight' : null; /* a street to keep clear: only rigs with a job go in */
      if (d) f.stage = { ...near2(d.node, home, null, d.off, tight && (n => tight(n, j))), why: 'dead', off: d.off }; else { const c = f.hold ? (lane1 ? [way] : [way, 1 - way]).map(z => drive(k, at, z, 0, true)).filter(q => q.node && q.gone <= (lane1 ? 600 : 300)).sort((p, q) => p.gone - q.gone)[0] : null; if (c) f.stage = { ...near2(c.node, home, k, '', tight && (n => tight(n, j))), why: f.hold }; } if (!f.stage) { const c = drive(k, at, way, 75), q0 = segs[c.k]; if (!f.hold && (q0.way && !HIGHWAY.test(q0.n || '') || tight && tight(q0.n, j))) { const e3 = drive(c.k, c.at, c.way, 0, true); if (e3.node && e3.gone <= 600) f.stage = { ...near2(e3.node, home, c.k, '', tight && (n => tight(n, j))), why: q0.way ? 'one' : 'tight' }; } } if (!f.stage) { const c = drive(k, at, way, 75), o = c.gone < 45 ? drive(k, at, 1 - way, 75 + past) : c, r = o.gone > c.gone + past ? o : c, w2 = r === c ? way : 1 - way; /* the road ends that way: wait on the far side of the first engine */ f.stage = { spot: lane(r, r.k === k ? side : flip(k, w2, r, side)), why: 'back', beyond: r !== c, feet: Math.round((r === c ? r.gone : r.gone - past) * FEET / 50) * 50 }; }
      kept.set(id2, f); if (kept.size > 60) kept.delete(kept.keys().next().value); return copy(f);
    }
    const copy = f => ({ ...f }), flip = (k, way, e, side) => (way === 1) === (e.way === 1) ? side : 1 - side; /* keeps to the same edge when the next piece of road was drawn the other way */
    /* A spot on the street that a corner opens onto, a little back from the corner, on the station's side. */
    function near2(n, home, not, off = '', slim = null) { const h = home && to(home.x, home.y), p = place(n), w = streets(), key = PLANS.norm(off), up3 = w.out.get(w.part(n)), l = nodes.get(n).filter(r => segs[r.k].c >= 2 && segs[r.k].n && (not == null || segs[r.k].key !== segs[not].key) && !(w.cutoff[r.k] && !(up3 && up3.k === r.k))), any = l.length ? l : nodes.get(n), good = any.filter(r => { const q = segs[r.k]; return !q.tons && !(q.way && !HIGHWAY.test(q.n || '')) && !(slim && slim(q.n)); }), all = good.length ? good : any.filter(r => !segs[r.k].tons), o = all.map(r => { const far = Math.min(25, segs[r.k].long * .6), at = r.e ? segs[r.k].long - far : far, q = curbPoint(r.k, at); return { spot: lane({ k: r.k, at }, r.e ? 0 : 1), street: segs[r.k].n, one: !!segs[r.k].way && !HIGHWAY.test(segs[r.k].n || ''), stub: segs[r.k].long < 20 /* too short to hold a rig */, d: h ? Math.hypot(q[0] - h[0], q[1] - h[1]) : Math.hypot(q[0] - p[0], q[1] - p[1]) }; }).sort((a, b) => a.stub - b.stub || (key && PLANS.norm(b.street) === key) - (key && PLANS.norm(a.street) === key) || a.d - b.d)[0]; return { spot: o.spot, street: o.street, busy: good.length ? '' : o.one ? 'one' : 'tight' }; }
    /* ---- who else goes in ----
       A dead end, a one-way street and a tight street fill up fast. NHFA 100.04 warns that bad staging can block the road for good, and SOG 3(c) warns about spots with one way in and out. So on those streets only the first engine and the tower go in. Anyone else needs a job in there that leaves a way past. */
    /* Everything behind the mouth of a dead end, with how far in each corner is. */
    const behind = new Map();
    function pocket(d, k) {
      const id3 = d.node + '|' + k; if (behind.has(id3)) return behind.get(id3); const in3 = new Set([k]), far = new Map(), s = segs[k], st = [s.a, s.b].filter(n => n !== d.node), seen = new Set(st); let ok = true;
      while (st.length) { const n = st.pop(); if (in3.size > 1500) { ok = false; break; } for (const r of nodes.get(n) || []) { in3.add(r.k); for (const m of [segs[r.k].a, segs[r.k].b]) if (m !== d.node && !seen.has(m)) { seen.add(m); st.push(m); } } }
      if (ok) { far.set(d.node, 0); const todo = [[0, d.node]]; while (todo.length) { todo.sort((a, b) => b[0] - a[0]); const [m, n] = todo.pop(); if (m > far.get(n)) continue; for (const { k: q } of nodes.get(n)) { if (!in3.has(q)) continue; const o = segs[q].a === n ? segs[q].b : segs[q].a, z = m + segs[q].long; if (!(far.get(o) <= z)) { far.set(o, z); todo.push([z, o]); } } } }
      const out = ok ? { has: q => in3.has(q), far: (q, at) => Math.min((far.get(segs[q].a) ?? 1e9) + at, (far.get(segs[q].b) ?? 1e9) + segs[q].long - at) } : null; behind.set(id3, out); if (behind.size > 200) behind.delete(behind.keys().next().value); return out;
    }
    const NEXT_TO = 70, onto = (x, y) => curbs(...to(x, y), { spread: 0, far: 60 })[0] || null, apart = (a, b) => Math.hypot((a.x - b.x) * KX, (a.y - b.y) * KY) * FEET;
    /* Can a rig stand here and leave a way past? ok, close (no room beside the first rigs), past (it would have to squeeze by the building), or block. */
    function room(f, spot, j, slim) {
      if (Math.min(apart(spot, f.engine), apart(spot, f.tower)) < NEXT_TO) return { is: 'close' }; const c = onto(spot.x, spot.y); if (!c) return { is: 'ok' }; const s = segs[c.k], w = f.dead ? pocket(f.dead, f.on.k) : null, inside3 = !!w && w.has(c.k), thin = slim && s.n && slim(s.n, j), say = { street: s.n, inside: inside3 };
      if (inside3 && w.far(c.k, c.at) > w.far(f.on.k, f.on.at) + 5) return { ...say, is: 'past' }; if (s.way && !HIGHWAY.test(s.n || '')) return { ...say, is: 'block', why: 'one' }; if (thin) return { ...say, is: 'block', why: 'tight', feet: thin }; return { ...say, is: 'ok' };
    }
    /* list: hydrants by hose, closest first. first: the one Engine 1 uses, or null for rural water. fdc: where it is, if we have it. */
    function crews(f, { j = -1, first = null, hydrants = [], fdc = null, tight: slim = null } = {}) {
      const back3 = f.rear, w = f.dead ? pocket(f.dead, f.on.k) : null, c = back3 && segs[back3.k]; let side = null; /* side C: the street behind must not be the same dead end. If it is a dead end, one-way or tight itself, only one rig goes */
      const sits = back3 && onto(back3.spot.x, back3.spot.y); if (back3 && back3.street && !(w && (w.has(back3.k) || sits && w.has(sits.k))) && !c.tons) side = { spot: back3.spot, street: back3.street, feet: back3.feet, solo: dead(back3.k, back3.at) ? 'dead' : c.way && !HIGHWAY.test(c.n || '') ? 'one' : slim && slim(c.n, j) ? 'tight' : '' };
      const two = first ? { h: first.h, ...room(f, first.h, j, slim) } : null; if (two && two.is === 'block' && two.why === 'tight' && f.stage.why !== 'back' && PLANS.norm(two.street) === PLANS.norm(f.stage.street || '')) { two.is = 'ok'; two.narrow = true; } /* everyone is waiting on that street anyway, so Engine 2 may as well take the hydrant */ /* the second water supply comes from another hydrant, and never from inside a street that has to stay clear */
      const from3 = fdc || (side && !side.solo ? side.spot : f.engine), other = first ? supply(from3, f.door, hydrants, { want: 5 }).filter(q => q.h !== first.h && q.hose <= CARRY.supply * 2).map(q => ({ ...q, ...room(f, q.h, j, slim) })).find(q => q.is === 'ok' && !q.inside) || null : null;
      const three = !first ? { is: 'rit' } : fdc ? { is: 'fdc', spot: fdc, from: other, inside: room(f, fdc, j, slim).inside } : side && !side.solo ? { is: 'side', spot: side.spot, from: other } : other ? { is: 'hydrant', spot: { x: other.h.x, y: other.h.y }, from: other } : { is: 'stage' };
      let bridge = null; for (const v of near(bin, ...to(f.engine.x, f.engine.y), 305)) { const q = segs[Math.floor(v / 1000)]; if (q.tons && Math.min(...q.p.map(z => Math.hypot(z[0] - f.engine.x * KX, z[1] - f.engine.y * KY))) < 305) bridge = { street: q.n, tons: q.tons, one: !!q.way }; }
      return { two, three, side, bridge };
    }
    /* A long driveway: the engine can also drive in. About 30 ft from the door, which is as close as SOG 3(c) wants it. */
    function drivein(f) { const d = to(f.door.x, f.door.y), e = to(f.tower ? f.tower.x : f.engine.x, f.tower ? f.tower.y : f.engine.y), set = Math.hypot(d[0] - e[0], d[1] - e[1]), k = Math.min(1, 9.2 / set); return back([d[0] + (e[0] - d[0]) * k, d[1] + (e[1] - d[1]) * k]); }

    /* 5-inch: from every hydrant around to where the engine stands. One walk finds them all. */
    /* Where a hydrant meets the road. By the curb: straight to it, never through a building. Set back on a lot: only along the driveways in D.legs (OpenStreetMap). No known way to it means no estimate from it. */
    const outs = new Map();
    function reach(h) {
      if (outs.has(h)) return outs.get(h); const p = to(h.x, h.y), l = []; roofsReady();
      for (const q of curbs(...p)) { if (q.d > HAND + segs[q.k].half) continue; const g = Math.max(.01, q.d), on = [q.x + (p[0] - q.x) / g, q.y + (p[1] - q.y) / g]; if (!roofHit(p, on) || shapes.length && [...near(roofs, ...p, 3)].some(k => inside(shapes[k], ...p))) l.push(q); else { const w = pull(p, on, HAND * 1.6); if (w) l.push({ ...q, d: w.m + 1, via: w.path }); } }
      if (!l.length) for (const s of (D.legs || {})[h.i] || []) { const c = book.chain(s), v = []; for (let i = 0; i < c.length; i += 2) v.push(to(c[i], c[i + 1])); const e = v[v.length - 1], q = curbs(...e, { spread: 0, far: 60 })[0]; if (!q) continue; let m = Math.hypot(v[0][0] - p[0], v[0][1] - p[1]) + q.d; for (let i = 1; i < v.length; i++) m += Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1]); l.push({ ...q, d: m, via: [p, ...v] }); }
      outs.set(h, l); return l;
    }
    function supply(engine, door, hydrants, { most = 1600, want = 3 } = {}) {
      const e = to(engine.x, engine.y), list = hydrants.filter(h => h.ok).map(h => ({ h, p: to(h.x, h.y) })).filter(r => Math.hypot(r.p[0] - e[0], r.p[1] - e[1]) < most).sort((a, b) => Math.hypot(a.p[0] - e[0], a.p[1] - e[1]) - Math.hypot(b.p[0] - e[0], b.p[1] - e[1])).slice(0, 40); if (!list.length) return [];
      const starts = curbs(...e, { spread: 6 }), goals = list.map(r => reach(r.h)), ways = starts.length ? walk(starts, goals, most * 1.5) : goals.map(() => null), out = [];
      list.forEach((r, n) => {
        /* 5-inch comes off the engine as it drives, so the way that counts is by road. Only a short pull over open ground is an answer by itself. A long one through yards is not: that hose would have to be dragged by hand. */
        const w = ways[n] && ways[n].m <= most * 1.5 ? ways[n] : null, straight = Math.hypot(r.p[0] - e[0], r.p[1] - e[1]), across = straight < HAND ? pull(e, r.p, HAND) : null;
        if (across && (!w || across.m <= w.m || w.cross.length)) out.push(made(r, across.m, across.path, [], straight)); else if (w) out.push({ ...made(r, w.m, [e, ...w.path, ...(w.end.via ? [...w.end.via].reverse() : [r.p])], w.cross, straight), from: w.from, lot: !!w.end.via && w.end.d > HAND + 10 });
      });
      const far = r => r.hose > CARRY.supply * 2; /* one that two engines can reach always beats one they cannot */ return out.sort((a, b) => far(a) - far(b) || a.score - b.score).slice(0, want);
      function made(r, m, path, cross, straight) { let drawn = 0; for (let i = 1; i < path.length; i++) drawn += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); const flat = Math.max(m, drawn, straight) * FEET, /* never less than the line on the map */ hose = up(flat * SLACK + 10, CARRY.length); return { h: r.h, flat: Math.round(flat), hose, lengths: hose / CARRY.length, engines: Math.ceil(hose / CARRY.supply), straight: Math.round(straight * FEET), cross: cross.map(c => ({ n: c.n, c: c.c, ...back(c.at) })), path: path.map(back).reverse(), score: flat * SLACK + cross.reduce((n, c) => n + (c.c > 2 ? 300 : 600), 0) /* going farther is worth it to keep a street open */ }; }
    }
    /* Hydrants right by a building that sits back from the road. They only help if the engine drives in, so they are kept apart. */
    function beside(f, hydrants) {
      const d = to(f.door.x, f.door.y), e = to(f.engine.x, f.engine.y), set = Math.hypot(d[0] - e[0], d[1] - e[1]); if (set < 45) return [];
      const k = Math.min(1, 9 / set), park = [d[0] + (e[0] - d[0]) * k, d[1] + (e[1] - d[1]) * k]; /* about 30 ft in front of the door */
      return hydrants.filter(h => h.ok).map(h => { const p = to(h.x, h.y), most = f.house ? HAND : 61 /* 200 ft over a parking lot, 125 through a yard */, w = Math.hypot(p[0] - park[0], p[1] - park[1]) < most ? pull(park, p, most) : null; return { h, m: w ? w.m : 1e9 }; }).filter(r => r.m < 1e9).sort((a, b) => a.m - b.m).slice(0, 2).map(r => ({ h: r.h, flat: Math.round(r.m * FEET), hose: up(r.m * FEET * SLACK + 10, CARRY.length), park: back(park) }));
    }
    /* A working hydrant close to the door that no road or driveway on our map leads to. Better to name it than to say there is no water. */
    const nearby = (f, hydrants) => hydrants.filter(h => h.ok && !reach(h).length).map(h => { const d = to(f.door.x, f.door.y), p = to(h.x, h.y); return { h, feet: Math.round(Math.hypot(p[0] - d[0], p[1] - d[1]) * FEET / 10) * 10 }; }).filter(r => r.feet <= 600).sort((a, b) => a.feet - b.feet)[0] || null;
    /* How far the building sits from the road: along its driveway if that is on the map, or straight if it is not. */
    const setback = f => Math.max(f.drive || 0, Math.hypot((f.tower.x - f.door.x) * KX, (f.tower.y - f.door.y) * KY)) * FEET;
    return { front, plan, nearby, setback, crews, room, pocket, dead, drivein, feet: (p, q) => Math.hypot((p.x - q.x) * KX, (p.y - q.y) * KY) * FEET, inner, supply, reach, beside, streets, place: n => back(place(n)), curbs: (x, y, o) => curbs(...to(x, y), o), segs, shapes: () => { roofsReady(); return shapes; }, box };
  }

  /* ---- ground height: small squares of 10 meter steps, only near hydrants ---- */
  function ground(buf) {
    const v = new DataView(buf), n = v.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = 4 + n + (n % 2), S = head.side, own = new Map(head.squares.map(([i, j], k) => [i + '_' + j, k]));
    const one = (c, r) => { const i = Math.floor(c / S), j = Math.floor(r / S), k = own.get(i + '_' + j); if (k === undefined) return NaN; const h = v.getInt16(at + (k * S * S + (r - j * S) * S + (c - i * S)) * 2, true); return h === -32768 ? NaN : h / 10; };
    /* height in feet at a spot on the map */
    return { feet(x, y) { const c = (x - head.x) / head.dx, r = (y - head.y) / head.dy, c0 = Math.floor(c), r0 = Math.floor(r), a = c - c0, b = r - r0, z = one(c0, r0) * (1 - a) * (1 - b) + one(c0 + 1, r0) * a * (1 - b) + one(c0, r0 + 1) * (1 - a) * b + one(c0 + 1, r0 + 1) * a * b; return isNaN(z) ? null : z; }, made: head.made };
  }
  return { open, ground, CARRY, PSI, FLOOR };
})();
