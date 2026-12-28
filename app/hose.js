/* ATLAS hose math. No screen code here, so the tests can use it too.
   Two jobs: lay 5-inch from a hydrant along the edge of the road, and work out how much handline reaches every part of a building.
   Every number is an estimate and is rounded UP to whole lengths of hose. */
'use strict';
self.HOSE = (() => {
  /* What we carry. 800 feet of 5-inch on an engine is the safe number the company set (28 December 2026). The rest is SOG 4(c), December 2018. */
  const CARRY = { supply: 800, length: 100, lines: [{ feet: 200, name: '200 ft crosslay, 1\u00be inch' }, { feet: 250, name: '250 ft crosslay, 1\u00be inch' }] };
  const FEET = 3.28084, SLACK = 1.1, FLOOR = 50, PSI = .433; /* slack: hose never lies straight. 50 ft of hose for each floor up or down. .433 psi for each foot of height. */
  /* Three sizes of road. half: from the center line to where the hose lies, in meters. toll: how much farther to go before crossing it is worth it: 200 ft for a side street, 300 for a main or county road, 650 for a highway. */
  const SIZE = { side: { half: 3.9, toll: 61 }, main: { half: 5, toll: 92 }, highway: { half: 6.5, toll: 200 }, closed: { half: 9, toll: 1e9 } };
  const sizeOf = (c, n) => c < 2 ? SIZE.closed : c > 2 ? SIZE.side : /HIGHWAY|\b(US|NJ|RT) \d|ROUTE (22|31|78|202|173|12)\b/i.test(n) ? SIZE.highway : SIZE.main; /* interstates and ramps: hose never goes there */
  const up = (f, by) => Math.ceil(f / by - 1e-9) * by;

  function open(book, M) {
    const { D } = book, KX = book.squeeze * PLANS.YARD, KY = PLANS.YARD, to = (x, y) => [x * KX, y * KY], back = p => ({ x: p[0] / KX, y: p[1] / KY });
    /* ---- the roads, cut wherever two of them meet ---- */
    const segs = [], ends = new Set(), id = (x, y) => x + ',' + y;
    const raw = M.roads.map(([c, k, s]) => ({ c, n: M.names[k], p: book.chain(s) })).filter(r => r.p.length > 3);
    for (const r of raw) { ends.add(id(r.p[0], r.p[1])); ends.add(id(r.p[r.p.length - 2], r.p[r.p.length - 1])); }
    for (const r of raw) { let from = 0; for (let i = 2; i < r.p.length; i += 2) if (i === r.p.length - 2 || ends.has(id(r.p[i], r.p[i + 1]))) { const q = r.p.slice(from, i + 2); from = i; if (q.length > 2) segs.push(cut(r, q)); } }
    function cut(r, q) { const p = []; for (let i = 0; i < q.length; i += 2) p.push(to(q[i], q[i + 1])); const at = [0]; for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { c: r.c, ...sizeOf(r.c, r.n), n: r.n === 'Unnamed Segment' ? '' : r.n, key: PLANS.norm(r.n), p, at, long: at[at.length - 1], a: id(q[0], q[1]), b: id(q[q.length - 2], q[q.length - 1]) }; }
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
    function curbs(x, y, { far = 400, key = '', spread = 12 } = {}) {
      const best = new Map(); for (let r = 60; r <= far; r *= 2.6) { for (const v of near(bin, x, y, r)) { const k = Math.floor(v / 1000), i = v % 1000, s = segs[k]; if (s.c < 2 || key && s.key !== key) continue; const q = drop(x, y, s.p[i - 1], s.p[i]); if (q.d <= far && (!best.has(k) || best.get(k).d > q.d)) best.set(k, { ...q, k, i, at: s.at[i - 1] + q.t * (s.at[i] - s.at[i - 1]) }); } if (best.size && Math.min(...[...best.values()].map(q => q.d)) <= r) break; }
      const l = [...best.values()].sort((a, b) => a.d - b.d); return l.filter((q, n) => !n || q.d < l[0].d + spread && !roadsHit([x, y], [q.x, q.y], q.k).size).slice(0, 4);
    }
    const leg = q => Math.max(0, q.d - segs[q.k].half);

    /* ---- the walk: every curb corner is a stop. Going along a curb costs its length. Crossing a road costs its width, plus a toll that makes it a last resort. ---- */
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
        for (const q of byRoad.get(k) || []) { const go = Math.abs(q.at - a), over = q.side !== side, t = c + go + leg(q) + (over ? w + s.toll : 0); if (t < hold[q.n]) { hold[q.n] = t; out[q.n] = { m: m + go + leg(q) + (over ? w : 0), prev, k, a, side, q, over }; } }
        for (const e of [0, 1]) { const n = e ? s.b : s.a, go = e ? s.long - a : a; push(c + go, spot(n, wedge(n, k, e, side)), m + go, { prev, k, a, z: e ? s.long : 0, side }); }
      };
      starts.forEach(q => { const c = leg(q), w = segs[q.k].half * 2; along(c, c, q.k, q.at, q.side, { start: q }); along(c + w + segs[q.k].toll, c + w, q.k, q.at, 1 - q.side, { start: q, over: true }); });
      while (heap.length) {
        const [c, s] = pop(); if (done.has(s)) continue; done.add(s); if (c > Math.max(...hold)) break; const [n, i] = [s.slice(0, s.lastIndexOf('#')), +s.slice(s.lastIndexOf('#') + 1)], l = nodes.get(n), m = from.get(s).m;
        /* leave along either road that touches this corner */
        for (const [r, first] of [[l[i], true], [l[(i + 1) % l.length], false]]) { const q = segs[r.k]; if (q.c < 2) continue; along(c, m, r.k, r.e ? q.long : 0, r.e === 0 ? first ? 0 : 1 : first ? 1 : 0, { at: s }); }
        /* or cross one of those two roads to the next corner */
        if (l.length > 1) for (const [r, to] of [[l[i], (i - 1 + l.length) % l.length], [l[(i + 1) % l.length], (i + 1) % l.length]]) { const q = segs[r.k]; push(c + q.toll + q.half * 2, spot(n, to), m + q.half * 2, { prev: { at: s }, cross: r.k, node: n }); }
      }
      return out.map(o => o && trail(o, from));
    }
    /* A piece of one curb, moved off the center line. */
    function curb(k, a, b, side) {
      const s = segs[k], o = [], put = d => { let i = 1; while (i < s.p.length - 1 && s.at[i] < d) i++; const u = s.p[i - 1], v = s.p[i], g = s.at[i] - s.at[i - 1] || 1, t = (d - s.at[i - 1]) / g, dx = (v[0] - u[0]) / g, dy = (v[1] - u[1]) / g, w = s.half * (side ? -1 : 1); o.push([u[0] + t * (v[0] - u[0]) - dy * w, u[1] + t * (v[1] - u[1]) + dx * w]); };
      const lo = Math.min(a, b), hi = Math.max(a, b); put(lo + Math.min(s.half, (hi - lo) / 2) * (lo < 1 ? 1 : 0)); for (let i = 1; i < s.p.length - 1; i++) if (s.at[i] > lo + 1 && s.at[i] < hi - 1) put(s.at[i]); put(hi - Math.min(s.half, (hi - lo) / 2) * (hi > s.long - 1 ? 1 : 0)); return a <= b ? o : o.reverse();
    }
    function trail(o, from) {
      const parts = [], cross = [], say = k => ({ n: segs[k].n, c: segs[k].c }), last = curb(o.k, o.a, o.q.at, o.side); if (o.over) { const z = curb(o.k, o.q.at, o.q.at, 1 - o.side); cross.push({ ...say(o.k), at: mid(last[last.length - 1], z[0]) }); last.push(z[0]); } parts.push(last);
      let p = o.prev; for (let guard = 0; p && !p.start && guard < 5000; guard++) { const f = from.get(p.at); if (f.cross != null) { const c = nodes.get(f.node).find(r => r.k === f.cross), s = segs[f.cross], a = Math.min(s.half * 1.6, s.long / 2), d = c.e ? s.long - a : a, l = curb(f.cross, d, d, 0)[0], r = curb(f.cross, d, d, 1)[0]; cross.push({ ...say(f.cross), at: mid(l, r) }); } else parts.push(curb(f.k, f.a, f.z, f.side)); p = f.prev; }
      if (p.start && p.over) cross.push({ ...say(p.start.k), at: [p.start.x, p.start.y] });
      return { m: o.m, path: parts.reverse().flat(), cross: cross.reverse(), start: p.start, end: o.q };
    }
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

    /* ---- the building: which one, how big, and where its front is ---- */
    const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
    const edge = (p, x, y) => { let b = null; for (let i = 0; i < p.length; i++) { const q = drop(x, y, p[i], p[(i + 1) % p.length]); if (!b || q.d < b.d) b = { ...q, i }; } return b; };
    function building(x, y) { roofsReady(); let best = -1, b = 40; for (const k of near(roofs, x, y, 60)) { const d = inside(shapes[k], x, y) ? 0 : edge(shapes[k], x, y).d; if (d < b) { b = d; best = k; } } return best; }
    /* The box around a building, turned the way its longest wall runs. */
    function box(p) { let best = null; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length], a = Math.atan2(q[1] - p[i][1], q[0] - p[i][0]), c = Math.cos(a), s = Math.sin(a), u = p.map(r => r[0] * c + r[1] * s), v = p.map(r => r[1] * c - r[0] * s), w = Math.max(...u) - Math.min(...u), h = Math.max(...v) - Math.min(...v); if (!best || w * h < best.w * best.h) best = { w, h, a }; } return best; }
    /* Where the engine stops and where the front door most likely is. Both can be moved by hand. */
    function front(j, x, y) {
      if (j >= 0) { x = D.places.x[j]; y = D.places.y[j]; } const [X, Y] = to(x, y), k = building(X, Y), shape = k >= 0 ? shapes[k] : null, street = j >= 0 ? book.names[D.places.s[j]] : '';
      const c = shape ? shape.reduce((a, q) => [a[0] + q[0] / shape.length, a[1] + q[1] / shape.length], [0, 0]) : [X, Y];
      let q = street && curbs(...c, { key: street, spread: 0, far: 500 })[0]; const any = curbs(...c, { spread: 0, far: 500 })[0]; if (!q || any && q.d > any.d * 3 + 60) q = any; if (!q) return null; /* on a corner, the front faces the street in the address */
      let door = [X, Y]; if (shape) { let b = 1e9; for (let i = 0; i < shape.length; i++) { const u = shape[i], v = shape[(i + 1) % shape.length], den = (q.x - c[0]) * (v[1] - u[1]) - (q.y - c[1]) * (v[0] - u[0]); if (!den) continue; const t = ((u[0] - c[0]) * (v[1] - u[1]) - (u[1] - c[1]) * (v[0] - u[0])) / den, w = ((u[0] - c[0]) * (q.y - c[1]) - (u[1] - c[1]) * (q.x - c[0])) / den; if (t > 0 && w >= 0 && w <= 1) { const d = [c[0] + t * (q.x - c[0]), c[1] + t * (q.y - c[1])], far = Math.hypot(d[0] - q.x, d[1] - q.y); if (far < b) { b = far; door = d; } } } }
      const s = segs[q.k], engine = curb(q.k, q.at, q.at, q.side)[0]; return { engine: back(engine), door: back(door), road: s.n, roof: k };
    }
    /* Handline: from the engine to the door, then everywhere inside. The published rule: length plus width of the building covers a floor, and each floor up or down takes one more 50 ft length. */
    function inner(f, stories) {
      roofsReady();
      const e = to(f.engine.x, f.engine.y), d = to(f.door.x, f.door.y), shape = f.roof >= 0 ? shapes[f.roof] : null, b = shape && box(shape), size = b ? [b.w * FEET, b.h * FEET].map(Math.round).sort((x, y) => y - x) : null;
      const set = Math.hypot(e[0] - d[0], e[1] - d[1]) * FEET, out = set * SLACK, floor = size ? size[0] + size[1] : 100, n = Math.max(1, Math.min(12, Math.ceil(stories || 2))), rows = [];
      const add = (name, f2, levels) => rows.push({ name, feet: Math.ceil(f2), hose: up(f2, 50), levels }); add('To the front door', out, 0); add('First floor, farthest room', out + floor, 0);
      if (n === 2) add('Second floor', out + floor + FLOOR, 1); if (n > 2) add(`Top floor (${n})`, out + floor + FLOOR * (n - 1), n - 1); add('Attic', out + floor + FLOOR * n, n); add('Basement', out + floor + FLOOR, -1);
      const most = Math.max(...rows.map(r => r.hose)); return { set: Math.round(set), size, rows, most, line: CARRY.lines.find(l => l.feet >= most) || null, short: Math.max(0, most - CARRY.lines[CARRY.lines.length - 1].feet), stories: n };
    }

    /* 5-inch: from every hydrant around to where the engine stands. One walk finds them all. */
    function supply(engine, door, hydrants, { most = 1600, want = 3 } = {}) {
      const e = to(engine.x, engine.y), list = hydrants.filter(h => h.ok).map(h => ({ h, p: to(h.x, h.y) })).filter(r => Math.hypot(r.p[0] - e[0], r.p[1] - e[1]) < most).sort((a, b) => Math.hypot(a.p[0] - e[0], a.p[1] - e[1]) - Math.hypot(b.p[0] - e[0], b.p[1] - e[1])).slice(0, 40); if (!list.length) return [];
      const starts = curbs(...e, { spread: 6 }), goals = list.map(r => curbs(...r.p)), ways = starts.length ? walk(starts, goals, most * 1.5) : goals.map(() => null), out = [];
      list.forEach((r, n) => {
        const w = ways[n], straight = Math.hypot(r.p[0] - e[0], r.p[1] - e[1]), across = straight < 107 ? pull(e, r.p, 130) : null; /* close by, with no road between: pull it across the lot */
        if (across && (!w || across.m <= w.m || w.cross.length)) out.push(made(r, across.m, across.path, [], straight)); else if (w && w.m <= most * 1.5) out.push(made(r, w.m, [e, ...w.path, r.p], w.cross, straight));
      });
      return out.sort((a, b) => a.score - b.score).slice(0, want);
      function made(r, m, path, cross, straight) { let drawn = 0; for (let i = 1; i < path.length; i++) drawn += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); const flat = Math.max(m, drawn, straight) * FEET, /* never less than the line on the map */ hose = up(flat * SLACK + 10, CARRY.length); return { h: r.h, flat: Math.round(flat), hose, lengths: hose / CARRY.length, engines: Math.ceil(hose / CARRY.supply), straight: Math.round(straight * FEET), cross: cross.map(c => ({ n: c.n, c: c.c, ...back(c.at) })), path: path.map(back).reverse(), score: flat * SLACK + cross.length * 150 }; }
    }
    /* Hydrants right by a building that sits back from the road. They only help if the engine drives in, so they are kept apart. */
    function beside(f, hydrants) {
      const d = to(f.door.x, f.door.y), e = to(f.engine.x, f.engine.y), set = Math.hypot(d[0] - e[0], d[1] - e[1]); if (set < 45) return [];
      const k = Math.min(1, 9 / set), park = [d[0] + (e[0] - d[0]) * k, d[1] + (e[1] - d[1]) * k]; /* about 30 ft in front of the door */
      return hydrants.filter(h => h.ok).map(h => { const p = to(h.x, h.y), w = Math.hypot(p[0] - park[0], p[1] - park[1]) < 107 ? pull(park, p, 130) : null; return { h, m: w ? w.m : 1e9 }; }).filter(r => r.m < 1e9).sort((a, b) => a.m - b.m).slice(0, 2).map(r => ({ h: r.h, flat: Math.round(r.m * FEET), hose: up(r.m * FEET * SLACK + 10, CARRY.length), park: back(park) }));
    }
    return { front, inner, supply, beside, curbs: (x, y, o) => curbs(...to(x, y), o), segs, shapes: () => { roofsReady(); return shapes; }, box };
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
