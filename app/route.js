/* Which landing zone or fill site is closest by road. Straight lines lie here: the reservoirs, the rivers and Route 78 are in the way. No screen in this file, so tests/route.mjs can prove it. Works with no signal. */
'use strict';
self.ROUTE = (() => {
  const FEET = 3.28084, FAR = 32000; /* a posted or closed bridge counts as 20 extra miles: used only if there is no other way in */
  function open(book, M) {
    const { D } = book, KX = book.squeeze * PLANS.YARD, KY = PLANS.YARD, segs = [], nodes = new Map(), ends = new Set(), id = (x, y) => x + ',' + y;
    const raw = M.roads.map(([c, k, s, way = 0, tons = 0, up = 0]) => ({ c, n: M.names[k], p: book.chain(s), way, tons, up /* which level each end is on: a road over a bridge does not meet the road under it */ })).filter(r => r.p.length > 3);
    for (const r of raw) { ends.add(id(r.p[0], r.p[1])); ends.add(id(r.p[r.p.length - 2], r.p[r.p.length - 1])); }
    const link = (n, k, e) => { nodes.has(n) ? nodes.get(n).push([k, e]) : nodes.set(n, [[k, e]]); };
    for (const r of raw) { let from = 0; for (let i = 2; i < r.p.length; i += 2) if (i === r.p.length - 2 || ends.has(id(r.p[i], r.p[i + 1]))) {
      const p = r.p.slice(from, i + 2), at = [0]; from = i; for (let q = 2; q < p.length; q += 2) at.push(at[at.length - 1] + Math.hypot((p[q] - p[q - 2]) * KX, (p[q + 1] - p[q - 1]) * KY));
      const s = { c: r.c, n: r.n === 'Unnamed Segment' ? '' : r.n, key: PLANS.norm(r.n || ''), way: r.way, bad: r.tons ? 'posted' : '', p, at, long: at[at.length - 1], a: id(p[0], p[1]) + (i + 2 - p.length === 0 && r.up >> 2 ? '^' + (r.up >> 2) : ''), b: id(p[p.length - 2], p[p.length - 1]) + (i === r.p.length - 2 && r.up & 3 ? '^' + (r.up & 3) : '') }; link(s.a, segs.length, 0); link(s.b, segs.length, 1); segs.push(s); } }
    /* squares, so only the roads close by are looked at */
    const BOX = 400, bin = new Map(); segs.forEach((s, k) => { const seen = new Set(); for (let i = 2; i < s.p.length; i += 2) { const x = [s.p[i - 2] * KX, s.p[i] * KX], y = [s.p[i - 1] * KY, s.p[i + 1] * KY]; for (let a = Math.floor(Math.min(...x) / BOX); a <= Math.floor(Math.max(...x) / BOX); a++) for (let b = Math.floor(Math.min(...y) / BOX); b <= Math.floor(Math.max(...y) / BOX); b++) seen.add(a * 1e4 + b); } for (const q of seen) bin.has(q) ? bin.get(q).push(k) : bin.set(q, [k]); });
    /* The spot on the road closest to a point. Not on an interstate or a ramp: nobody lives there. */
    function onto(x, y, { far = 1600, key = '', any = false } = {}) {
      const X = x * KX, Y = y * KY; let best = null; for (let a = Math.floor((X - far) / BOX); a <= Math.floor((X + far) / BOX); a++) for (let b = Math.floor((Y - far) / BOX); b <= Math.floor((Y + far) / BOX); b++) for (const k of bin.get(a * 1e4 + b) || []) {
        const s = segs[k]; if (!any && s.c < 2 || key && s.key !== key) continue;
        for (let i = 2; i < s.p.length; i += 2) { const ax = s.p[i - 2] * KX, ay = s.p[i - 1] * KY, dx = s.p[i] * KX - ax, dy = s.p[i + 1] * KY - ay, t = Math.max(0, Math.min(1, ((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(X - ax - t * dx, Y - ay - t * dy); if (d <= far && (!best || d < best.d - .01)) best = { k, d, at: s.at[i / 2 - 1] + t * Math.hypot(dx, dy), x: (ax + t * dx) / KX, y: (ay + t * dy) / KY }; }
      } return best;
    }
    /* Posted and closed bridges, from the map's own list. The bridge's road name has to match, so the road underneath is not blamed. No match, no guess. A crossing 12 ft or lower counts too, and there it is the road underneath. */
    const bridges = []; for (const m of D.items) { const h = /LOW: (\d+) ft (\d+) in (on|under)/.exec(m.n || ''), low = h && +h[1] * 12 + +h[2] <= 144; if (low && h[3] === 'under') { const w = onto(m.x, m.y, { far: 60, key: PLANS.norm((m.t.split(' over ')[1] || '').replace(/\(.*?\)/g, '')) }); if (w) { segs[w.k].bad = segs[w.k].bad || 'low'; bridges.push([m.t, segs[w.k].n, Math.round(w.d)]); } continue; } if (!low && !/POSTED FOR WEIGHT|CLOSED|TON LIMIT/i.test(`${m.t} ${m.n} ${m.kind}`) || !/weight|closure/i.test(m.kind)) continue; const name = PLANS.norm(m.t.split(' over ')[0].replace(/\(.*?\)/g, '')), w = / over /.test(m.t) && onto(m.x, m.y, { far: 120, key: name }) || (/ over /.test(m.t) ? null : onto(m.x, m.y, { far: 40, any: true })); if (w) { segs[w.k].bad = /CLOSED/.test(m.n) || /closure/i.test(m.kind) ? 'closed' : low && !/POSTED|TON LIMIT/.test(m.n) ? 'low' : 'posted'; bridges.push([m.t, segs[w.k].n, Math.round(w.d)]); } }
    const start = (x, y, street) => (street && onto(x, y, { far: 400, key: PLANS.norm(street) })) || onto(x, y);
    /* From one spot, the way by road to each place in the list. A place has g: where its driveway meets the road, and inn: feet from there to it. */
    function to(from, list, { bridges: all = false, low: duck = false /* small rigs: a low crossing is no reason to go around */ } = {}) {
      const s0 = segs[from.k], best = new Map(), prev = new Map(), heap = [], far = s => s.bad && !all && !(duck && s.bad === 'low'), cost = s => s.long + (far(s) ? FAR : 0);
      const push = (m, n) => { let i = heap.push([m, n]) - 1; while (i) { const u = (i - 1) >> 1; if (heap[u][0] <= heap[i][0]) break; [heap[u], heap[i]] = [heap[i], heap[u]]; i = u; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = i * 2 + 1; if (l >= heap.length) break; if (l + 1 < heap.length && heap[l + 1][0] < heap[l][0]) l++; if (heap[i][0] <= heap[l][0]) break; [heap[i], heap[l]] = [heap[l], heap[i]]; i = l; } } return top; };
      const reach = (n, m, k, up) => { if (!(best.get(n) <= m)) { best.set(n, m); prev.set(n, [k, up]); push(m, n); } };
      if (s0.way >= 0) reach(s0.b, s0.long - from.at, from.k, null); if (s0.way <= 0) reach(s0.a, from.at, from.k, null);
      while (heap.length) { const [m, n] = pop(); if (m > best.get(n)) continue; for (const [k, e] of nodes.get(n)) { const s = segs[k]; if (e ? s.way > 0 : s.way < 0) continue; reach(e ? s.a : s.b, m + cost(s), k, n); } }
      const cross = l => ({ street: l[0].n, closed: l.some(q => q.bad === 'closed'), low: l.every(q => q.bad === 'low') });
      return list.map(t => {
        const g = t.gate || (t.gate = t.g ? onto(t.g[0], t.g[1], { far: 60 }) || onto(t.x, t.y) : onto(t.x, t.y)); if (!g) return null; const s = segs[g.k]; let m = 1e12, end = null;
        if (s.way >= 0 && best.has(s.a) && best.get(s.a) + g.at < m) { m = best.get(s.a) + g.at; end = s.a; } if (s.way <= 0 && best.has(s.b) && best.get(s.b) + s.long - g.at < m) { m = best.get(s.b) + s.long - g.at; end = s.b; }
        if (g.k === from.k && (s.way >= 0 && g.at >= from.at || s.way <= 0 && g.at <= from.at)) { m = Math.abs(g.at - from.at); end = null; } if (m > 1e11) return null;
        /* the line to draw, and any bridge on the way */
        const cut = (q, a, b) => { const o = [], z = v => { for (let i = 1; i < q.at.length; i++) if (v <= q.at[i] || i === q.at.length - 1) { const t2 = (v - q.at[i - 1]) / (q.at[i] - q.at[i - 1] || 1); return [q.p[i * 2 - 2] + t2 * (q.p[i * 2] - q.p[i * 2 - 2]), q.p[i * 2 - 1] + t2 * (q.p[i * 2 + 1] - q.p[i * 2 - 1])]; } }; o.push(z(a)); const mid = []; q.at.forEach((v, i) => { if (v > Math.min(a, b) && v < Math.max(a, b)) mid.push([q.p[i * 2], q.p[i * 2 + 1]]); }); if (a > b) mid.reverse(); o.push(...mid, z(b)); return o; };
        const line = [], bad = []; let under = ''; if (end === null) line.push(...cut(s, from.at, g.at)); else { const back = [cut(s, end === s.a ? 0 : s.long, g.at)]; let n = end; for (;;) { const [k, up] = prev.get(n), q = segs[k]; if (up === null) { back.push(cut(q, from.at, n === q.b ? q.long : 0)); break; } if (far(q)) m -= FAR; if (all ? q.bad : far(q)) bad.push(q); else if (q.bad) under = q.n; back.push(up === q.a ? cut(q, 0, q.long) : cut(q, q.long, 0)); n = up; } back.reverse().forEach(p => line.push(...p)); }
        const inn = t.inn != null ? t.inn : Math.round(g.d * FEET); return { to: t, feet: m * FEET + inn, road: m * FEET, inn, line, under, bridge: bad.length && !all ? cross(bad) : null, over: bad.length && all ? cross(bad) : null };
      }).filter(Boolean).sort((a, b) => !!a.bridge - !!b.bridge || a.feet - b.feet);
    }
    return { onto, start, to, segs, nodes, bridges };
  }
  const miles = feet => feet < 1000 ? `${Math.round(feet / 50) * 50} ft` : `${(feet / 5280).toFixed(1)} miles`;
  return { open, miles };
})();
