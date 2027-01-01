/* ATLAS Recon: the public data file, open.json. It is made by tools/opendata.py and comes from the locked company Drive.
   Each source is one layer. A new file replaces the whole layer, so nothing old stays on a tablet. A pin from the company map is never touched. */
'use strict';
(() => {
  const OLD = 2 * 365.25 * 864e5;
  const when = d => { const [y, m] = d.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); }, aged = l => !!l.date && !l.still && Date.now() - new Date(l.date + 'T12:00:00') >= OLD;
  /* D is the directory and O is the public data. Without O, or with a damaged one, Recon opens as it always did. */
  PLANS.join = (D, O) => {
    const L = O && O.v === 1 && Array.isArray(O.layers) ? O.layers : [], by = Object.fromEntries(L.map(l => [l.id, l])), dx = L.length ? Math.round((O.from[0] - D.from[0]) * 1e5) : 0, dy = L.length ? Math.round((O.from[1] - D.from[1]) * 1e5) : 0;
    const out = new Set(L.flatMap(l => l.drop || [])), towers = ((by.towers || {}).items || []).map(m => [m.x + dx, m.y + dy]), no = k => { const n = D.kinds.indexOf(k); return n < 0 ? D.kinds.push(k) - 1 : n; };
    /* A warning that the records for a bridge disagree outranks any one record. It is written in index.json, so it is carried onto the public entry that replaces or hides that one, with every number in it. */
    const torn = D.items.map(m => [m, (/RECORDS DISAGREE\..*$/s.exec(m.n || '') || [''])[0]]).filter(q => q[1]), tear = (x, y) => torn.filter(([m]) => Math.hypot(m.x - x, m.y - y) < 80).map(q => q[1]).sort((a, b) => b.length - a.length)[0];
    if (L.length) D.items = D.items.filter(m => { const k = D.kinds[m.k]; return !m.src || !(out.has(k) || k === 'Radio or cell tower' && towers.some(t => Math.hypot(t[0] - m.x, t[1] - m.y) < 120)); });
    const shift = r => { const o = r.slice(); o[0] += dx; o[1] += dy; return o; };
    for (const l of L) for (const m of l.items || []) D.items.push({ i: '', k: no(m.kind), t: m.t, n: m.n, a: m.a, x: m.x + dx, y: m.y + dy, d: [], src: m.src + (aged(l) ? ', over 2 years old' : ''), open: l.id });
    if (torn.length) for (const m of D.items) if (m.open === 'bridges') { const w = tear(m.x, m.y); if (w) m.n = `${w.replace(/\s*\.?\s*$/, '.')} ${m.n}`; }
    if (by.flood) D.flood = by.flood.shapes.map(([z, r]) => [z, r.map(shift)]);
    const book = PLANS.open(D), wide = r => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of r) for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
    const shapes = l => (l ? l.shapes : []).map(s => { const r = s[s.length - 1].map(p => book.chain(shift(p))); return { s, r, b: wide(r) }; }), land = shapes(by.land), wells = shapes(by.wells);
    const has = (l, x, y) => l.find(({ r, b }) => { if (x < b[0] || y < b[1] || x > b[2] || y > b[3]) return false; let c = false; for (const p of r) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; });
    book.stops = D.items.filter(m => ['Weight or height limit', 'Bridge Height Restriction', 'Road/Bridge Weight Restriction', 'Road/Bridge Closure'].includes(m.kind));
    /* The township line, for the Box Info map. Without it the map still opens. */
    book.town = shapes(by.town).flatMap(s => s.r); book.town.name = by.town ? by.town.shapes[0][0] : ''; const edge = shapes(by.town); book.inTown = (x, y) => (h => h ? h.s[0] : '')(has(edge, x, y));
    /* Access roads, and the ways in to a property. Only what is known: a property that is not in the list says nothing. */
    const sites = (by.ways ? by.ways.sites : []).map(s => { const r = s[3].map(p => book.chain(shift(p))); return { s, r, b: wide(r) }; });
    book.ways2 = { lines: (by.ways ? by.ways.shapes : []).map(s => ({ k: s[0], n: s[1], gate: !!s[2], r: s[3].map(p => book.chain(shift(p))) })), date: by.ways ? when(by.ways.date) : '',
      into: (x, y) => { const h = has(sites, x, y); if (!h) return null; const n = new Map(); for (const [, , road, side] of h.s[2]) { const k = road + (side ? ', ' + side + ' side' : ''); n.set(k, (n.get(k) || 0) + 1); } return { around: !!h.s[0], gate: !!h.s[1], roads: [...n], at: h.s[2].map(q => [q[0] + dx, q[1] + dy]) }; } };
    /* What free records say about the building at an address. Null when they say nothing. */
    const built = new Map((by.built ? by.built.sites : []).map(([x, y, v]) => [(x + dx) + ',' + (y + dy), v])); book.built = j => (j >= 0 && built.get(D.places.x[j] + ',' + D.places.y[j])) || null;
    const mines = D.items.filter(m => m.kind === 'Old mine');
    book.open = {
      layers: L.map(l => ({ ...l, aged: aged(l), said: l.date ? `Data from ${when(l.date)}` : `The agency gives no date. Copied ${when(l.copied)}` })), calls: (by.calls || {}).list || [], callsNote: by.calls ? by.calls.markers : '', callsDate: by.calls ? when(by.calls.date) : '',
      land: (x, y) => { const h = has(land, x, y); return h ? { name: h.s[0], who: h.s[1], acres: h.s[2], date: when(by.land.copied) } : null; }, well: (x, y) => !!has(wells, x, y),
      flood: by.flood ? `. FEMA map, copied ${when(by.flood.copied)}` : '', mines: (x, y) => book.nearest(mines, x, y, 3, 150)
    };
    return book;
  };
})();
