/* The line at the top of every address in Recon: which box this is, and whether a hydrant is in reach. The rest is one tap away. */
'use strict';
let boxBack = null;
/* Hydrant water for one spot, by the same route the Hose screen uses. */
function waterAt(a) {
  const f = a.j >= 0 ? setup(a.j) : setup(-1, a.x, a.y); if (!f) return null; if (f.lost) return f.doubt === 'none' ? { c: 'part', t: 'No building here on our map', s: noBuilding(a.j) } : { c: 'part', t: 'Find the driveway first', s: 'Our map does not show how you get in, so there is no hose number.' }; const H = hoses(), drive = Math.round(H.setback(f) / 10) * 10, up = drive > 150 ? drive : 0 /* a long driveway counts too */, w = H.supply(f.engine, f.door, book.D.hydrants, { want: 4 })[0], ft = w && `${comma(w.hose)} ft of 5-inch${w.h.pvt ? ' from a PRIVATE hydrant' : ''}${up ? ` to the road, plus ${f.drive ? 'about' : 'at least'} ${comma(up)} ft of driveway` : ''}.`, need = w ? w.hose + up : 0;
  if (w && need <= HOSE.CARRY.supply) return { c: 'wet', t: 'Hydrant water', s: ft }; if (w && need <= HOSE.CARRY.supply * 2) return { c: 'part', t: 'Hydrant water, needs 2 engines', s: ft };
  if (w && w.hose <= HOSE.CARRY.supply * 2) return { c: 'part', t: 'Hydrant at the road, long driveway', s: `${ft} Together that is more than two engines carry.` };
  const n = H.beside({ ...f, engine: f.tower }, book.D.hydrants)[0]; if (n) return { c: 'part', t: 'Hydrant on the property', s: `${n.h.pvt ? 'PRIVATE. ' : ''}Reaches only if the engine drives in.` };
  const c = H.nearby(f, book.D.hydrants); if (c) return { c: 'part', t: 'Hydrant close by, not measured', s: `${c.h.pvt ? 'PRIVATE hydrant' : 'Hydrant'} ${c.h.t || ''} is about ${comma(c.feet)} ft from the building in a straight line. No driveway to it on our map, so find the way on scene.` };
  return { c: 'dry', t: 'No hydrant in reach', s: `Plan on RURAL WATER OPERATIONS.${w ? ` Closest one mapped is ${ft}` : ''}` };
}
function boxLine(a, me, thing) {
  const here = FIREBOX.at(book, a.x, a.y, a.town || (me && me.town) || (thing && thing.kind ? book.townOf(Math.max(0, book.closest(a.x, a.y, 400))) : ''), me && !me.coord ? me.far * PLANS.FEET : 0); let w = me && (me.hw ? me.hw.h.x : me.rough || (m => m && m.h.x && m.m < 12)(book.mileAt(a.x, a.y))) /* fences and walls along an interstate: a hydrant close by may still be out of reach */ ? null : thing && !thing.kind && thing.flow !== undefined || thing && thing.kind === 'Pond or lake' ? null : waterAt(a);
  if (w && w.c === 'dry' && !here) w = null; /* outside our boxes we do not hold every hydrant, so nothing is said about ones we cannot see */
  if (!here && !w) return null; const s = el('section', 'boxline ' + (w ? w.c : '')), d = el('div'); s.id = 'boxline';
  if (here) d.append(el('b', '', here.name)); if (w) d.append(el('strong', '', w.t)); const small = [w && w.s, here && here.small].filter(Boolean).join(' '); if (small) d.append(el('small', '', small)); s.append(d);
  if (here) { const b = el('button', '', 'View Box'); b.id = 'viewbox'; b.onclick = () => { const was = shown; openBox(here.b.n, () => card(placeCard(...was)), a.title || (me && (me.title || 'My Location')) || 'the map spot'); }; s.append(b); } return s;
}
function boxCard(n, back, from) { const b = FIREBOX.get(book.D, n), k = back && el('button', 'back', `Back to ${from}`); if (k) { k.id = 'boxback'; k.onclick = back; } return [head(n, FIREBOX.kind(b)), k, ...FIREBOX.body(book, b, call === 'crash' ? 'mva' : 'fire', m => back ? openBox(m, back, from) : card(boxCard(m)))].filter(Boolean); }
function openBox(n, back, from) { card(boxCard(n, back, from)); boxBack = back; }

/* ---- Box Map: with it on, the bar at the bottom says which box this tablet is in, and keeps up as the rig moves. ---- */
let boxFix = null, boxStop = null, boxTimer = 0, boxAgain = 0, boxNow = '';
function boxWatch() {
  if (self.SIZEUP) return; /* there the box is on the card of every address, so no bar, no cross and no location */
  if (on.has('boxes') === !!boxStop) return whichBox(); if (!on.has('boxes')) { boxStop(); boxStop = null; boxFix = null; clearTimeout(boxAgain); return whichBox(); }
  let stop = null, over = false; const look1 = () => { if (over) return; if (document.hidden || !book) { boxAgain = setTimeout(look1, 3000); return; } const next = p => { if (p && !p.rough) { const x = (p.lng - book.D.from[0]) * 1e5, y = (p.lat - book.D.from[1]) * 1e5; boxFix = book.reach(x, y) ? { x, y, far: p.acc, at: Date.now() } : null; if (boxFix) map.me({ x, y, far: p.acc }); whichBox(); } boxAgain = setTimeout(look1, 8000); };
    stop = GPS.start({ good: next, end: m => { if (!/not allowed|cannot find/.test(m)) next(null); } }); };
  boxStop = () => { over = true; if (stop) stop(); }; look1(); whichBox();
}
/* This tablet if it is on the screen and was found in the last minute. If not, the middle of the map, and it says so. */
function whichBox() {
  if (self.SIZEUP) return;
  clearTimeout(boxTimer); boxTimer = setTimeout(() => {
    const bar = $('inbox'), yes = on.has('boxes') && !!map; bar.hidden = !yes; if (!yes) { if (map && boxNow) { boxNow = ''; map.over({ mid: false }); } return; }
    const s = map.state(), p = boxFix && Date.now() - boxFix.at < 60000 && map.spot(boxFix.x, boxFix.y), mine = !!p && p[0] > 0 && p[1] > 0 && p[0] < s.w && p[1] < s.h, x = mine ? boxFix.x : s.cx, y = mine ? boxFix.y : s.cy, j = book.closest(x, y, 400), r = FIREBOX.at(book, x, y, j >= 0 ? book.townOf(j) : '', mine ? boxFix.far * PLANS.FEET : 0);
    bar.replaceChildren(el('small', '', mine ? 'You are in' : 'Middle of the map'), el('b', '', r ? r.name : 'No box here')); if (r && r.small) bar.append(el('small', '', r.small)); bar.dataset.box = r ? r.b.n : ''; bar.classList.toggle('mine', mine);
    const now = mine ? 'me' : 'mid'; if (now !== boxNow) { boxNow = now; map.over({ mid: !mine }); }
  }, 120);
}
