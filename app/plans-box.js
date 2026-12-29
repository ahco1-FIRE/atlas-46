/* The line at the top of every address in Recon: which box this is, and whether a hydrant is in reach. The rest is one tap away. */
'use strict';
let boxBack = null, boxList = null;
const boxes = () => boxList ||= FIREBOX.list(book.D);
/* Feet to the closest line of a box. */
function boxEdge(b, x, y) {
  const K = book.squeeze * PLANS.YARD, V = PLANS.YARD; let m = 1e12;
  for (const p of b.p) for (let i = 0, n = p.length / 2; i < n; i++) { const k = (i + 1) % n, ax = (p[i * 2] - x) * K, ay = (p[i * 2 + 1] - y) * V, dx = (p[k * 2] - p[i * 2]) * K, dy = (p[k * 2 + 1] - p[i * 2 + 1]) * V, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(ax + t * dx, ay + t * dy)); }
  return m * PLANS.FEET;
}
/* The box or boxes at a spot. Some streets in our town were left between the lines when the boxes were drawn: those get the closest box, and say so. */
function boxAt(x, y, town, far = 0) {
  const all = boxes(), order = { high: 0, road: 1, fire: 2 }, names = new Set(book.zonesAt(x, y).map(z => z.n)), inn = all.filter(b => names.has(b.n)).sort((p, q) => order[p.k] - order[q.k]), D = book.D;
  if (inn.length) { const edge = far && all.filter(b => b.k === 'fire' && !names.has(b.n)).map(b => [boxEdge(b, x, y), b]).sort((p, q) => p[0] - q[0])[0]; return { b: inn[0], name: inn[0].n + (inn[0].k === 'high' ? ' (HIGH HAZARD)' : inn[0].k === 'road' ? ' (I-78)' : ''), small: [inn.length > 1 && `Also ${inn.slice(1).map(b => b.n).join(', ')}.`, edge && edge[0] < Math.max(far, 100) && `Near the line with ${edge[1].n}.`].filter(Boolean).join(' ') }; }
  if (!D.boxes || !(D.boxes.towns || []).includes(town)) return null;
  const l = all.filter(b => b.k === 'fire').map(b => [boxEdge(b, x, y), b]).sort((p, q) => p[0] - q[0]); if (!l.length) return null;
  return l[1] && l[1][0] - l[0][0] < 150 ? { b: l[0][1], name: `${l[0][1].n} or ${l[1][1].n.replace('BOX ', '')}`, small: 'This spot is between the two lines on the box map.' } : { b: l[0][1], name: `Closest: ${l[0][1].n}`, small: 'This spot is just outside its line on the box map.' };
}
/* Hydrant water for one spot, by the same route the Hose screen uses. */
function waterAt(a) {
  const f = a.j >= 0 ? setup(a.j) : setup(-1, a.x, a.y); if (!f) return null; const H = hoses(), w = H.supply(f.engine, f.door, book.D.hydrants, { want: 4 })[0], ft = w && `${comma(w.hose)} ft of 5-inch${w.h.pvt ? ' from a PRIVATE hydrant' : ''}.`;
  if (w && w.hose <= HOSE.CARRY.supply) return { c: 'wet', t: 'Hydrant water', s: ft }; if (w && w.hose <= HOSE.CARRY.supply * 2) return { c: 'part', t: 'Hydrant water, needs 2 engines', s: ft };
  const n = H.beside({ ...f, engine: f.tower }, book.D.hydrants)[0]; if (n) return { c: 'part', t: 'Hydrant on the property', s: `${n.h.pvt ? 'PRIVATE. ' : ''}Reaches only if the engine drives in.` };
  return { c: 'dry', t: 'No hydrant in reach', s: `Plan on RURAL WATER OPERATIONS.${w ? ` Closest one mapped is ${ft}` : ''}` };
}
function boxLine(a, me, thing) {
  const here = boxAt(a.x, a.y, a.town || (me && me.town) || (thing && thing.kind ? book.townOf(Math.max(0, book.closest(a.x, a.y, 400))) : ''), me && !me.coord ? me.far * PLANS.FEET : 0); let w = thing && !thing.kind && thing.flow !== undefined ? null : waterAt(a);
  if (w && w.c === 'dry' && !here) w = null; /* outside our boxes we do not hold every hydrant, so nothing is said about ones we cannot see */
  if (!here && !w) return null; const s = el('section', 'boxline ' + (w ? w.c : '')), d = el('div'); s.id = 'boxline';
  if (here) d.append(el('b', '', here.name)); if (w) d.append(el('strong', '', w.t)); const small = [w && w.s, here && here.small].filter(Boolean).join(' '); if (small) d.append(el('small', '', small)); s.append(d);
  if (here) { const b = el('button', '', 'View Box'); b.id = 'viewbox'; b.onclick = () => { const was = shown; openBox(here.b.n, () => card(placeCard(...was)), a.title || (me && (me.title || 'My Location')) || 'the map spot'); }; s.append(b); } return s;
}
function boxCard(n, back, from) { const b = boxes().find(q => q.n === n), k = back && el('button', 'back', `Back to ${from}`); if (k) { k.id = 'boxback'; k.onclick = back; } return [head(n, FIREBOX.kind(b)), k, ...FIREBOX.body(book.D, b, m => back ? openBox(m, back, from) : card(boxCard(m)))].filter(Boolean); }
function openBox(n, back, from) { card(boxCard(n, back, from)); boxBack = back; }
