/* The line at the top of every address in Recon: which box this is, and whether a hydrant is in reach. The rest is one tap away. */
'use strict';
let boxBack = null;
/* Hydrant water for one spot, by the same route the Hose screen uses. */
function waterAt(a) {
  const f = a.j >= 0 ? setup(a.j) : setup(-1, a.x, a.y); if (!f) return null; const H = hoses(), w = H.supply(f.engine, f.door, book.D.hydrants, { want: 4 })[0], ft = w && `${comma(w.hose)} ft of 5-inch${w.h.pvt ? ' from a PRIVATE hydrant' : ''}.`;
  if (w && w.hose <= HOSE.CARRY.supply) return { c: 'wet', t: 'Hydrant water', s: ft }; if (w && w.hose <= HOSE.CARRY.supply * 2) return { c: 'part', t: 'Hydrant water, needs 2 engines', s: ft };
  const n = H.beside({ ...f, engine: f.tower }, book.D.hydrants)[0]; if (n) return { c: 'part', t: 'Hydrant on the property', s: `${n.h.pvt ? 'PRIVATE. ' : ''}Reaches only if the engine drives in.` };
  return { c: 'dry', t: 'No hydrant in reach', s: `Plan on RURAL WATER OPERATIONS.${w ? ` Closest one mapped is ${ft}` : ''}` };
}
function boxLine(a, me, thing) {
  const here = FIREBOX.at(book, a.x, a.y, a.town || (me && me.town) || (thing && thing.kind ? book.townOf(Math.max(0, book.closest(a.x, a.y, 400))) : ''), me && !me.coord ? me.far * PLANS.FEET : 0); let w = me && (me.hw ? me.hw.h.x : me.rough || (m => m && m.h.x && m.m < 12)(book.mileAt(a.x, a.y))) /* fences and walls along an interstate: a hydrant close by may still be out of reach */ ? null : thing && !thing.kind && thing.flow !== undefined ? null : waterAt(a);
  if (w && w.c === 'dry' && !here) w = null; /* outside our boxes we do not hold every hydrant, so nothing is said about ones we cannot see */
  if (!here && !w) return null; const s = el('section', 'boxline ' + (w ? w.c : '')), d = el('div'); s.id = 'boxline';
  if (here) d.append(el('b', '', here.name)); if (w) d.append(el('strong', '', w.t)); const small = [w && w.s, here && here.small].filter(Boolean).join(' '); if (small) d.append(el('small', '', small)); s.append(d);
  if (here) { const b = el('button', '', 'View Box'); b.id = 'viewbox'; b.onclick = () => { const was = shown; openBox(here.b.n, () => card(placeCard(...was)), a.title || (me && (me.title || 'My Location')) || 'the map spot'); }; s.append(b); } return s;
}
function boxCard(n, back, from) { const b = FIREBOX.get(book.D, n), k = back && el('button', 'back', `Back to ${from}`); if (k) { k.id = 'boxback'; k.onclick = back; } return [head(n, FIREBOX.kind(b)), k, ...FIREBOX.body(book, b, call === 'crash' ? 'mva' : 'fire', m => back ? openBox(m, back, from) : card(boxCard(m)))].filter(Boolean); }
function openBox(n, back, from) { card(boxCard(n, back, from)); boxBack = back; }
