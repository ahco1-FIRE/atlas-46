/* ATLAS Recon, the Hose screen: 5-inch from the hydrant to the front of the building, and handline from the engine to every part of it. The math is in hose.js. */
'use strict';
let chart = null, ways = null, land = null, lay = null;
const hoses = () => ways ||= HOSE.open(book, chart);
/* Ground heights are a small file of their own. Without it, everything else still works. */
async function landReady() { const b = await ATLAS.plans.file('ground.bin'); if (b) try { land = HOSE.ground(b); } catch (err) { console.error(err); } }
/* Streets of about 20 ft or less, read off the aerial photos. */
let slim = new Map();
async function slimReady() { const b = await ATLAS.plans.file('streets.json'); if (b) JSON.parse(new TextDecoder().decode(b)).tight.forEach(([n, t, w]) => slim.set(PLANS.norm(n) + '|' + (t === 'Clinton Town' ? 'Town of Clinton' : t), w)); }
const tight = (n, j) => j >= 0 ? slim.get(PLANS.norm(n) + '|' + book.townOf(j)) || null : null;
const setup = (j, x, y) => hoses().plan(j, x, y, book.D.hydrants, { home: book.home46, tight, use: useOf });
const useOf = j => { const k = j >= 0 ? book.D.places.f[j] : -1; return k >= 0 ? book.about(j).facts?.use || '' : ''; };
const floorsOf = j => { const k = j >= 0 ? book.D.places.f[j] : -1; return k >= 0 ? parseFloat(book.D.facts[k][1]) || 0 : 0; };
/* On an address card, hydrants come in the order of the hose it takes to reach them, not in a straight line through someone's yard. */
function routed(a) {
  if (a.j < 0) return a; const f = setup(a.j); if (!f) return a; const l = hoses().supply(f.engine, f.door, book.D.hydrants, { want: 3 }), near = hoses().beside({ ...f, engine: f.tower }, book.D.hydrants); if (!l.length && !near.length) return a;
  a.close = a.hydrants; const row = (r, road) => ({ h: r.h, m: r.flat / PLANS.FEET, feet: Math.ceil(r.flat / 10) * 10, way: book.compass(a.x, a.y, r.h.x, r.h.y), road }); a.hydrants = [...near.map(r => row(r, false)), ...l.filter(r => !near.some(q => q.h === r.h)).map(r => row(r, true))].sort((p, q) => p.m - q.m).slice(0, 3); return a;
}
const comma = n => n.toLocaleString(), lengths = n => n === 1 ? '1 length' : `${n} lengths`;
/* More than 6 extra lengths is not a stretch anyone makes from the street. Say so, and do not count lengths. */
const tooFar = r => r.add > 6;
/* The button on an address card. It says more only when a line will not reach. */
function hoseButton(a, title) {
  const b = el('button', 'hosego', 'Hose & Staging'), f = a.j >= 0 && setup(a.j), r = f && hoses().inner(f, floorsOf(a.j) || 2); b.id = 'hosehere'; if (r && r.add && !f.doubt && !f.lost) b.append(el('small', '', tooFar(r) ? 'Too far for a handline from the street' : `Handline is short from the street: add ${lengths(r.add)}`)); b.onclick = () => hose(a.j, a.x, a.y, a.town ? `${title}, ${a.town}` : title); return b;
}
function hose(j, x, y, name) {
  const f = setup(j, x, y); if (!f) return say('No road close enough to lay hose from.'); const known = floorsOf(j);
  lay = { j, x, y, name, f, known, stories: Math.max(1, Math.ceil(known || 2)), pick: null, more: false }; hoseCard(true);
}
function hoseCard(fit) {
  const { f } = lay, H = hoses(), r = H.inner(f, lay.stories), list = H.supply(f.engine, f.door, book.D.hydrants, { want: 4 }), w = list.find(q => q.h === lay.pick) || list[0] || null, out = [head('Hose & Staging', lay.name)];
  out.push(el('p', 'advice', 'Recommended only. The officer decides.'));
  const flow = h => /\d/.test(h.flow || '') ? h.flow : '', named = h => h.t ? `hydrant ${h.t}` : 'the hydrant', cap = t => t[0].toUpperCase() + t.slice(1), roads = c => { const n = new Map(); c.forEach(q => { const k = q.n || 'a side road'; n.set(k, (n.get(k) || 0) + 1); }); return [...n].map(([k, v]) => k + (v > 1 ? ` ${v === 2 ? 'twice' : v + ' times'}` : '')).join(', '); };
  /* hose: one line for the handline, one for the 5-inch, and more only if something is wrong */
  const long = w && !lay.pick && !f.lost && w.hose > HOSE.CARRY.supply * 2, shown = w && !long && !f.lost ? w : null, kids = [], back = Math.round(H.feet(f.tower, f.door)), inside = lay.inside;
  const big = /^(Commercial|Industrial)/.test(useOf(lay.j)) ? ' Commercial building: SOG 5(b) calls for 2½-inch, a 250 ft dead lay.' : '';
  if (f.lost) kids.push(fact('Find the driveway first', `Our map does not show how you get in. The closest road is ${f.road || 'one with no name'}, about ${comma(back)} ft away, and it may not be the way in.`, '', 'orange'));
  else if (back > 150) kids.push(fact(`Sits about ${comma(Math.round(back / 10) * 10)} ft off the road`, 'The 5-inch number is to the road in front. If Engine 1 goes up the driveway, add that distance.', '', 'orange'));
  if (f.doubt) kids.push(fact('Size up the handline on scene', f.doubt === 'none' ? 'No building on our map here.' : 'Our map may have the wrong building here.', '', 'orange'));
  else if (tooFar(r) && !inside) kids.push(fact('Too far for a handline from the street', `About ${comma(r.line + r.add * 50)} ft to the farthest room. Drive in, or use a closer door.${big}`, '', 'orange'));
  else if (r.add) { kids.push(fact(`Add ${lengths(r.add)} to the ${r.line} ft crosslay`, `${r.add * 50} ft more, to reach the farthest room.${r.size && r.size[0] * r.size[1] > 6000 ? ' Big building: a closer door saves hose.' : ''}${big}`, '', 'orange')); }
  else kids.push(fact(`The ${r.close ? r.line : r.best.feet} ft crosslay should reach`, r.close ? 'Close call. Have 1 more length ready.' + big : (lay.known || lay.told ? '' : `Counting ${lay.stories} floors: not on record, so check. `) + (r.attic ? `For the attic, add ${lengths(r.attic)}.` : '') + big, '', 'green'));
  if (back > 150) { const b = el('button', 'back', inside ? 'Put the engine back on the street' : 'What if the engine drives in?'); b.id = 'drivein'; b.onclick = () => { lay.inside = !inside; f.engine = inside ? lay.street : (lay.street = f.engine, H.drivein(f)); lay.pick = null; hoseCard(true); }; kids.push(b); }
  const odd = (long || !w) && !f.lost ? H.nearby(f, book.D.hydrants) : null; if (odd) kids.push(fact(`Hydrant ${odd.h.t || ''} is about ${comma(odd.feet)} ft from the building`, `Straight line only. No driveway to it on our map, so find the way on scene.${odd.h.pvt ? ' PRIVATE.' : ''}`, '', 'orange'));
  if (f.lost) ; else if (long) kids.push(fact(`Closest mapped hydrant is ${comma(w.hose)} ft of 5-inch away`, 'More than two engines carry. Use a closer hydrant if you see one. If not, plan on RURAL WATER OPERATIONS.', '', 'orange'));
  else if (!w) kids.push(fact('No mapped hydrant within reach', 'Use one if you see it. If not, plan on RURAL WATER OPERATIONS.', '', 'orange'));
  else if (w) {
    kids.push(fact(`${comma(w.hose)} ft of 5-inch`, [`From ${named(w.h)}${w.h.pvt ? ' (PRIVATE)' : ''}`, w.lot ? 'set back on a lot, by its driveway' : '', flow(w.h), w.engines > 1 ? `needs ${w.engines} engines, at ${comma(HOSE.CARRY.supply)} ft each` : ''].filter(Boolean).join(', '), '', 'blue'));
    if (w.cross.length) kids.push(fact(`5-inch blocks ${roads(w.cross)}`, 'Marked on the map.', '', 'red'));
    const L = lay, b = el('button', 'back small', 'This hydrant is not working'); b.id = 'badhere'; b.onclick = () => badForm(w.h, () => hose(L.j, L.x, L.y, L.name)); kids.push(b);
  }
  /* Nobody knows the way in, so nothing below would be true. No hose number, no rig on the map. */
  if (f.lost) {
    const gone = el('button', 'back', 'Remove From the Map'); gone.id = 'hoseoff'; gone.onclick = () => { closeCard(); map.pin(null); noHose(); };
    out.push(part('Hose', [kids[0]]), part('Staging', [fact('Not shown until the way in is known', 'Tell the officer which road the driveway is on, then size up from there.')]), gone); noHose(); map.pin(f.door); card(out); if (fit) map.go(f.door.x, f.door.y, .7); return;
  }
  out.push(part('Hose', kids));
  /* staging. First to arrive get a job, by NHFA best practices 100.03 with hydrants and 100.04 without, and our own SOG 3(c) and 5(b). Everyone after that stages. hose.js decides who can fit; this part only puts it in words. */
  const d = f.dead, st = f.stage, lane = f.on && !H.segs[f.on.k].n ? 'This lane' : H.segs[f.on.k].n, thin = f.width ? `about ${f.width} ft wide` : '', out2 = st.street && PLANS.norm(st.street) !== PLANS.norm(lane) ? st.street : '', m = Math.round(H.feet(f.tower, st.spot) / 50) * 50, rows = [], rural = !shown;
  const fdc = lay.j >= 0 && !rural && book.about(lay.j).here.find(q => q.kind === 'FDC'), slimmed = n => tight(n, lay.j), crew = H.crews(f, { j: lay.j, first: shown, hydrants: book.D.hydrants, fdc: fdc ? { x: fdc.x, y: fdc.y } : null, tight: slimmed }), { two, three, side } = crew;
  const from2 = q => `Second water supply: ${named(q.h)}, ${comma(q.hose)} ft of 5-inch.`, dot = t => t && !/[.!?]$/.test(t) ? t + '.' : t, corner = out2 ? `Stage on ${out2}` : `Stage before the turn onto ${lane}`, wait = f.hold && st.why !== 'back' ? corner : 'Stage', job = 'Crew reports to Command, then backs up the first line.', sideC = side ? `Side C, on ${side.street}` : '', helper = 'Goes in only if Engine 1 needs help with water.';
  const clear = [f.hold && fact(`Keep ${lane} clear`, `${d ? 'One way in' : f.one ? 'One-way street' : 'Narrow street'}${thin ? `, ${thin}` : ''}. Only Engine 1, the tower ladder and a rig with a job go in.`, '', 'orange'), crew.bridge && fact(`Do not cross the ${crew.bridge.street} Bridge`, `Posted at ${crew.bridge.tons} tons, one way. No apparatus.`, '', 'red')].filter(Boolean);
  rows.push(['Engine 1', inside ? 'Side A, in the driveway, about 30 ft from the building' : f.moved ? 'Where you put it' : f.short ? 'Side A, as far past the building as the street allows' : 'Side A, just past the building', inside ? 'One way in and out. The tower ladder cannot use the front if the engine is in it.' : '']);
  rows.push(['Tower Ladder', 'Side A, in front of the building', back > 100 ? `The front door is about ${back} ft from the street. It may not reach from there.` : '']);
  if (rural) rows.push(['Engine 2', f.hold && out2 ? `Water supply, where ${lane} meets ${out2}` : 'Water supply, where Engine 1 started its 5-inch', 'May draft from a portable tank. Leave room for tenders.']);
  else if (two.is === 'ok') rows.push(['Engine 2', `At ${named(two.h)}`, `Supports the hydrant. ${job}${two.inside || two.narrow ? ' Pull tight to the hydrant side.' : ''}`]);
  else if (two.is === 'close') rows.push(['Engine 2', wait, `${cap(named(two.h))} is right by Engine 1, with no room for a second rig. ${job}`]);
  else rows.push(['Engine 2', wait, `${cap(named(two.h))} is ${two.is === 'past' ? 'past the building. A second engine would have to get by Engine 1.' : `on ${two.street}, which is ${two.why === 'one' ? 'one way' : `about ${two.feet} ft wide`}. A rig there blocks the street.`} ${helper}`]);
  const out3 = 'Crew is two-out until RIT arrives.';
  if (three.is === 'rit') rows.push(['Engine 3', wait, 'Crew is RIT. The rig backs up Engine 2.'], ['Tenders', `${wait} for assignment`, 'The first one may be the water source at the scene.']);
  else if (three.is === 'fdc') rows.push(['Engine 3', 'At the FDC', [dot(words(fdc)), three.from && from2(three.from), 'Pump at 150 psi.', out3].filter(Boolean).join(' ')]);
  else if (three.is === 'side') rows.push(['Engine 3', sideC, [three.from && from2(three.from), out3].filter(Boolean).join(' ')]);
  else if (three.is === 'hydrant') rows.push(['Engine 3', `At ${named(three.from.h)}`, `Second water supply, ${comma(three.from.hose)} ft of 5-inch. ${out3}`]);
  else rows.push(['Engine 3', wait, `No second hydrant it can use without blocking the street or running out of hose. ${out3}`]);
  rows.push(side ? ['Squad or 2nd Truck', sideC, side.solo ? `${side.street} ${side.solo === 'dead' ? 'has one way in' : side.solo === 'one' ? 'is one way' : 'is narrow'}. Room for this rig only.` : ''] : ['Squad or 2nd Truck', wait, 'Takes side C if there is a way around the building.']);
  rows.push(['All Others', f.hold || st.why !== 'back' ? st.why === 'back' ? `Stage about ${Math.max(50, st.feet)} ft back, all on one side` : corner : `Stage about ${Math.max(50, st.feet)} ft ${st.beyond ? 'past Engine 1' : 'back'}, all on one side`, [st.busy && out2 ? `${out2} is ${st.busy === 'one' ? 'one way' : 'narrow'} too. Leave a way through.` : f.hold && st.why === 'back' ? 'No corner close by. Leave a way through.' : shown ? 'Keep a lane open on the side away from the hydrants.' : 'Keep a lane open down the middle.', st.why !== 'back' && m > 600 ? `The turn is about ${comma(m)} ft from the building.` : '', 'First officer there runs staging and reports to Command.'].filter(Boolean).join(' ')]);
  const g = el('div', 'rigs'); g.id = 'rigs'; rows.forEach(([a, b, c]) => { const q = el('div'); q.append(el('b', /^Stage/.test(b) ? 'wait' : '', a), el('span', '', b)); if (c) q.append(el('small', '', c)); g.append(q); }); out.push(part('Staging', [...clear, g, el('p', 'src', `Follows NHFA best practice ${rural ? '100.04' : '100.03'} and Township SOG 3(c) and 5(b).`)]));
  /* everything else, out of the way */
  const more = el('details', 'guide'), ul = el('div', 'lines'); more.id = 'hosemore'; more.open = lay.more; more.ontoggle = () => { if (lay) lay.more = more.open; }; more.append(el('summary', '', 'Change it, or see the numbers'), ul);
  const move = el('div', 'docs tools2'), nudge = (text, id, key) => { const b = el('button', '', text); b.id = id; b.onclick = () => { const p = f[key]; aimAt((x, y) => { f[key] = { x, y }; if (key === 'engine') { lay.pick = null; lay.inside = false; f.moved = true; } hoseCard(true); }, () => hoseCard(true)); map.go(p.x, p.y, 2.6); }; move.append(b); }; nudge('Move Engine 1', 'moveengine', 'engine'); nudge('Move the front door', 'movedoor', 'door');
  const floors = el('div', 'chips floors'); floors.id = 'floors'; [1, 2, 3, 4, 5].forEach(n => { const b = el('button', '', n === 1 ? '1 floor' : String(n)); b.setAttribute('aria-pressed', n === lay.stories); b.onclick = () => { lay.stories = n; lay.told = true; hoseCard(); }; floors.append(b); }); if (lay.stories > 5) { const b = el('button', '', String(lay.stories)); b.setAttribute('aria-pressed', true); floors.append(b); }
  const dl = el('dl', 'facts reachlist'); r.rows.forEach(q => dl.append(el('dt', '', q.name), el('dd', '', `${comma(q.hose)} ft`))); ul.append(move, floors, dl);
  if (w) {
    const a = land && land.feet(w.h.x, w.h.y), b = land && land.feet(f.door.x, f.door.y); if (a != null && b != null) { const q = Math.round(b - a), p = Math.round(Math.abs(q) * HOSE.PSI); ul.append(fact(Math.abs(q) < 5 ? 'About level with the hydrant' : `${Math.abs(q)} ft ${q > 0 ? 'uphill' : 'downhill'} from the hydrant`, p < 2 ? '' : q > 0 ? `Loses about ${p} psi to height` : `Gains about ${p} psi from height`)); }
    const others = list.filter(q => q !== w || long), near = H.beside({ ...f, engine: f.tower }, book.D.hydrants).filter(q => q.h !== w.h || q.hose < w.hose); if (others.length || near.length) { const o = el('div', 'rows'); o.id = 'otherplugs'; near.forEach(q => { const k = el('button', '', `${cap(named(q.h))}: ${comma(q.hose)} ft${flow(q.h) ? `, ${flow(q.h)}` : ''}, if the engine drives in to the building`); k.onclick = () => { if (!inside) lay.street = f.engine; lay.inside = back > 150; f.engine = q.park; f.moved = !lay.inside; lay.pick = q.h; hoseCard(true); }; o.append(k); }); others.forEach(q => { const k = el('button', '', `${cap(named(q.h))}: ${comma(q.hose)} ft${flow(q.h) ? `, ${flow(q.h)}` : ''}${q.cross.length ? `. Blocks ${roads(q.cross)}` : '. No street blocked'}`); k.onclick = () => { lay.pick = q.h; hoseCard(true); }; o.append(k); }); ul.append(el('p', 'cross', 'Use a different hydrant'), o); }
  }
  ul.append(el('p', 'src', `Front door is about ${comma(r.set)} ft from the engine. ${r.units ? `${r.units} addresses share this roof, so each gets its own slice, about ${r.size[0]} by ${r.size[1]} ft.` : r.size ? `Building is about ${r.size[0]} by ${r.size[1]} ft.` : 'No building outline here, so it allows 100 ft to cross a floor.'} Each floor up or down adds ${r.rise} ft${r.rise === 25 ? ', the figure for a house' : ''}.${lay.known ? '' : ' Number of floors is not on record: tap the right one.'}`), el('p', 'src', `Hose is rounded up, with 10% extra for bends. Wires, parked cars, fences and soft ground do not show.${thin ? ' Street width was read off a 2025 aerial photo, good to about 2 ft.' : ''}`), el('p', 'cross', 'Where This Comes From'), el('p', 'src', `NHFA ${rural ? '100.04, areas without public water' : '100.03, areas with hydrants'}: who goes where, by order of arrival. North Hunterdon Fire Alliance, signed April 23, 2017, when it was the North Hunterdon Mutual Aid Group.`), el('p', 'src', 'SOG 3(c), Apparatus Placement, October 2019: first engine just past the building, room for the ladder in front, 30 ft from the building, keep an access lane, beware of spots with one way in and out.'), el('p', 'src', 'SOG 5(b), Structure Fires: Engine 1 lays in, Engine 2 stops at the hydrant, ladder in front. SOG 4(c), Fire Hose, December 2018: crosslay lengths.'), ...(f.one || crew.bridge ? [el('p', 'src', `One-way streets: State of New Jersey road map${crew.bridge ? ' and Town of Clinton code 135-28. Bridge limit: code 135-27' : ' and town code'}.`)] : []), ...(f.hold ? [el('p', 'src', 'Neither one says which rigs stay out of a dead end, a one-way street or a narrow street. That part is ATLAS advice.')] : []), el('p', 'src', 'NHFA: tell the other units if you set up differently. Ambulances stay out of the hot zone and able to leave.'));
  const gone = el('button', 'back', 'Remove From the Map'); gone.id = 'hoseoff'; gone.onclick = () => { closeCard(); map.pin(null); noHose(); }; out.push(more, gone);
  const e2 = two && two.is === 'ok' ? { x: two.h.x, y: two.h.y } : null, e3 = three.spot || null, both = !!side && e3 === side.spot, me = lay; lay = null; card(out); lay = me; map.pin(null); map.keep(shown ? [w.h] : []);
  map.over({ hose: { path: shown ? w.path : [], cross: shown ? w.cross : [], engine: f.engine, door: f.door, rigs: [['Engine 1', f.engine, 0], ['Tower', f.tower, 0], ...(e2 ? [['Engine 2', e2, 0]] : []), ...(e3 ? [[both ? 'Engine 3, squad' : 'Engine 3', e3, 0]] : []), ...(side && !both ? [['Squad', side.spot, 0]] : []), ['Staging', st.spot, 1]] } });
  $('hosebtn').textContent = r.add && !f.doubt && !f.lost && !tooFar(r) ? `Hose: add ${lengths(r.add)}` : 'Hose & Staging'; $('hosebtn').hidden = false;
  if (fit) { const p = [f.engine, f.door, ...(m < 1500 ? [st.spot] : []), ...(e3 && H.feet(e3, f.tower) < 900 ? [e3] : []), ...(shown && w.flat < 4000 ? w.path : [])], X = p.map(q => q.x), Y1 = p.map(q => q.y); frame(Math.min(...X), Math.min(...Y1), Math.max(...X), Math.max(...Y1)); }
}
/* Put a stretch of map in the part of the screen the card does not cover. */
function frame(x0, y0, x1, y1) {
  const s = map.state(), tall = innerHeight > innerWidth, side = Math.min(544, s.w * .58), w = tall ? s.w : s.w - side, h = tall ? s.h * .36 : s.h, m = Math.min(3, (w - 90) / Math.max(1, (x1 - x0) * book.squeeze * PLANS.YARD), (h - 90) / Math.max(1, (y1 - y0) * PLANS.YARD)), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
  map.go(x, y, m); const z = map.state().m * PLANS.YARD; tall ? map.go(x, y - s.h * .32 / z, 0) : map.go(x - side / 2 / (book.squeeze * z), y, 0);
}
function noHose() { lay = null; $('hosebtn').hidden = true; if (map) map.over({ hose: null }); }
