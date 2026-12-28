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
/* The button on an address card. It says more only when a line will not reach. */
function hoseButton(a, title) {
  const b = el('button', 'hosego', 'Hose and staging'), f = a.j >= 0 && setup(a.j), r = f && hoses().inner(f, floorsOf(a.j) || 2); b.id = 'hosehere'; if (r && r.add) b.append(el('small', '', `Handline is short from the street: add ${lengths(r.add)}`)); b.onclick = () => hose(a.j, a.x, a.y, a.town ? `${title}, ${a.town}` : title); return b;
}
function hose(j, x, y, name) {
  const f = setup(j, x, y); if (!f) return say('No road close enough to lay hose from.'); const known = floorsOf(j);
  lay = { j, name, f, known, stories: Math.max(1, Math.ceil(known || 2)), pick: null, more: false }; hoseCard(true);
}
function hoseCard(fit) {
  const { f } = lay, H = hoses(), r = H.inner(f, lay.stories), list = H.supply(f.engine, f.door, book.D.hydrants, { want: 4 }), w = list.find(q => q.h === lay.pick) || list[0] || null, out = [head('Hose and staging', lay.name)];
  out.push(el('p', 'advice', 'Recommended only. The officer decides.'));
  const flow = h => /\d/.test(h.flow || '') ? h.flow : '', named = h => h.t ? `hydrant ${h.t}` : 'the hydrant', cap = t => t[0].toUpperCase() + t.slice(1), roads = c => { const n = new Map(); c.forEach(q => { const k = q.n || 'a side road'; n.set(k, (n.get(k) || 0) + 1); }); return [...n].map(([k, v]) => k + (v > 1 ? ` ${v === 2 ? 'twice' : v + ' times'}` : '')).join(', '); };
  /* hose: one line for the handline, one for the 5-inch, and more only if something is wrong */
  const long = w && !lay.pick && w.hose > HOSE.CARRY.supply * 2, own = w && w.flat <= 150, shown = w && !long ? w : null, kids = [], back = Math.round(H.feet(f.tower, f.door)), inside = lay.inside;
  if (r.add) { kids.push(fact(`Add ${lengths(r.add)} to the ${r.line} ft crosslay`, `${r.add * 50} ft more, to reach the farthest room.${r.size && r.size[0] * r.size[1] > 6000 ? ' Big building: a closer door saves hose.' : ''}`, '', 'orange')); }
  else kids.push(fact(r.close ? `The ${r.line} ft crosslay should reach` : `The ${r.best.feet} ft crosslay reaches`, r.close ? 'Close call. Have 1 more length ready.' : r.attic ? `For the attic, add ${lengths(r.attic)}.` : '', '', 'green'));
  if (back > 150) { const b = el('button', 'back', inside ? 'Put the engine back on the street' : 'What if the engine drives in?'); b.id = 'drivein'; b.onclick = () => { lay.inside = !inside; f.engine = inside ? lay.street : (lay.street = f.engine, H.drivein(f)); lay.pick = null; hoseCard(true); }; kids.push(b); }
  if (long) kids.push(fact(`Closest mapped hydrant is ${comma(w.hose)} ft of 5-inch away`, 'More than two engines carry. Plan on RURAL WATER OPERATIONS, or look for a closer one.', '', 'orange'));
  else if (!w) kids.push(fact('Plan on RURAL WATER OPERATIONS', 'No mapped hydrant within reach.', '', 'orange'));
  else if (w) {
    kids.push(fact(`${comma(w.hose)} ft of 5-inch`, [`From ${named(w.h)}${w.h.pvt ? ' (PRIVATE)' : ''}`, flow(w.h), w.engines > 1 ? `needs ${w.engines} engines, at ${HOSE.CARRY.supply} ft each` : ''].filter(Boolean).join(', '), '', 'blue'));
    if (w.cross.length) kids.push(fact(`5-inch blocks ${roads(w.cross)}`, 'Marked on the map.', '', 'red'));
  }
  out.push(part('Hose', kids));
  /* staging. First to arrive get a job, by the Alliance best practices: 100.03 with hydrants, 100.04 without. Everyone after that stages. */
  const d = f.dead, st = f.stage, lane = f.on && !H.segs[f.on.k].n ? 'This lane' : H.segs[f.on.k].n, thin = f.width ? `about ${f.width} ft wide` : '', out2 = st.street && PLANS.norm(st.street) !== PLANS.norm(lane) ? st.street : '', m = Math.round(H.feet(f.tower, st.spot) / 50) * 50, rows = [], rural = !shown;
  const fdc = lay.j >= 0 && !rural && book.about(lay.j).here.find(q => q.kind === 'FDC'), sideC = f.rear && f.rear.street ? `Side C, on ${f.rear.street}` : '', at3 = rural ? null : fdc ? { x: fdc.x, y: fdc.y } : sideC ? f.rear.spot : null;
  const second = shown && (at3 ? H.supply(at3, f.door, book.D.hydrants, { want: 4 }) : list).find(q => q.h !== w.h && q.hose <= HOSE.CARRY.supply * 2), from2 = second ? `Second water supply: ${named(second.h)}, ${comma(second.hose)} ft of 5-inch.` : '', dot = t => t && !/[.!?]$/.test(t) ? t + '.' : t; /* measured to where Engine 3 is, not to Engine 1 */
  rows.push(['Engine 1', inside ? 'Side A, in the driveway, about 30 ft from the building' : f.moved ? 'Where you put it' : f.short ? 'Side A, as far past the building as the street allows' : 'Side A, just past the building', inside ? 'One way in and out. The tower ladder cannot use the front if the engine is in it.' : '']);
  rows.push(['Tower ladder', 'Side A, in front of the building', back > 100 ? `The front door is about ${back} ft from the street. It may not reach from there.` : '']);
  rows.push(rural ? ['Engine 2', d && out2 ? `Water supply, where ${lane} meets ${out2}` : 'Water supply, at the start of the supply line', 'May draft from a portable tank. Leave room for tenders.'] : own ? ['Engine 2', 'Stage', `Engine 1 can reach ${named(w.h)} itself. Crew comes up for the back-up line.`] : ['Engine 2', `At ${named(w.h)}`, 'Supports the hydrant. Crew takes the back-up line.']);
  if (rural) { rows.push(['Engine 3', 'Stage', 'Crew is RIT. The rig backs up Engine 2.'], ['Tenders', 'Stage for assignment', 'The first one may be the water source at the scene.']); }
  else if (fdc) rows.push(['Engine 3', 'At the FDC', [dot(words(fdc)), from2, 'Pump at 150 psi.'].filter(Boolean).join(' ')]);
  else if (sideC) rows.push(['Engine 3', sideC, from2]);
  else if (second) rows.push(['Engine 3', `At ${named(second.h)}`, `Second water supply, ${comma(second.hose)} ft of 5-inch. No street reaches side C.`]);
  else { rows.push(['Engine 3', 'Stage', 'Second water supply goes here if one is found.']); }
  if (sideC) rows.push(['Squad, 2nd truck', sideC, '']); else { rows.push(['Squad, 2nd truck', 'Stage', 'Side C if there is a way around the building.']); }
  rows.push(['Everyone else', d || st.why === 'tight' ? out2 ? `Stage on ${out2}` : `Stage before the turn onto ${lane}` : `Stage about ${Math.max(50, st.feet)} ft ${st.beyond ? 'past Engine 1' : 'back'}, all on one side`, [d ? `${lane} has one way in${thin ? ` and is ${thin}` : ''}. ${m > 600 ? `The turn is about ${comma(m)} ft from the building.` : 'Do not pinch it off.'}` : thin ? `${lane} is ${thin}.${st.why === 'back' ? ' Leave a way through.' : ''}` : shown ? 'Keep a lane open. Stay off the 5-inch.' : 'Keep a lane open.', 'First officer there runs staging.'].join(' ')]);
  const g = el('div', 'rigs'); g.id = 'rigs'; rows.forEach(([a, b, c]) => { const q = el('div'); q.append(el('b', /^Stage/.test(b) ? 'wait' : '', a), el('span', '', b)); if (c) q.append(el('small', '', c)); g.append(q); }); out.push(part('Staging', g));
  /* everything else, out of the way */
  const more = el('details', 'guide'), ul = el('div', 'lines'); more.id = 'hosemore'; more.open = lay.more; more.ontoggle = () => { if (lay) lay.more = more.open; }; more.append(el('summary', '', 'Change it, or see the numbers'), ul);
  const move = el('div', 'docs tools2'), nudge = (text, id, key) => { const b = el('button', '', text); b.id = id; b.onclick = () => { const p = f[key]; aimAt((x, y) => { f[key] = { x, y }; if (key === 'engine') { lay.pick = null; lay.inside = false; f.moved = true; } hoseCard(true); }, () => hoseCard(true)); map.go(p.x, p.y, 2.6); }; move.append(b); }; nudge('Move Engine 1', 'moveengine', 'engine'); nudge('Move the front door', 'movedoor', 'door');
  const floors = el('div', 'chips floors'); floors.id = 'floors'; [1, 2, 3, 4, 5].forEach(n => { const b = el('button', '', n === 1 ? '1 floor' : String(n)); b.setAttribute('aria-pressed', n === lay.stories); b.onclick = () => { lay.stories = n; hoseCard(); }; floors.append(b); }); if (lay.stories > 5) { const b = el('button', '', String(lay.stories)); b.setAttribute('aria-pressed', true); floors.append(b); }
  const dl = el('dl', 'facts reachlist'); r.rows.forEach(q => dl.append(el('dt', '', q.name), el('dd', '', `${comma(q.hose)} ft`))); ul.append(move, floors, dl);
  if (w) {
    const a = land && land.feet(w.h.x, w.h.y), b = land && land.feet(f.door.x, f.door.y); if (a != null && b != null) { const q = Math.round(b - a), p = Math.round(Math.abs(q) * HOSE.PSI); ul.append(fact(Math.abs(q) < 5 ? 'About level with the hydrant' : `${Math.abs(q)} ft ${q > 0 ? 'uphill' : 'downhill'} from the hydrant`, p < 2 ? '' : q > 0 ? `Loses about ${p} psi to height` : `Gains about ${p} psi from height`)); }
    const others = list.filter(q => q !== w || long), near = H.beside({ ...f, engine: f.tower }, book.D.hydrants).filter(q => q.h !== w.h || q.hose < w.hose); if (others.length || near.length) { const o = el('div', 'rows'); o.id = 'otherplugs'; near.forEach(q => { const k = el('button', '', `${cap(named(q.h))}: ${comma(q.hose)} ft${flow(q.h) ? `, ${flow(q.h)}` : ''}, if the engine drives in to the building`); k.onclick = () => { if (!inside) lay.street = f.engine; lay.inside = back > 150; f.engine = q.park; f.moved = !lay.inside; lay.pick = q.h; hoseCard(true); }; o.append(k); }); others.forEach(q => { const k = el('button', '', `${cap(named(q.h))}: ${comma(q.hose)} ft${flow(q.h) ? `, ${flow(q.h)}` : ''}${q.cross.length ? `. Blocks ${roads(q.cross)}` : '. No street blocked'}`); k.onclick = () => { lay.pick = q.h; hoseCard(true); }; o.append(k); }); ul.append(el('p', 'cross', 'Use a different hydrant'), o); }
  }
  ul.append(el('p', 'src', `Front door is about ${comma(r.set)} ft from the engine. ${r.units ? `${r.units} addresses share this roof, so each gets its own slice, about ${r.size[0]} by ${r.size[1]} ft.` : r.size ? `Building is about ${r.size[0]} by ${r.size[1]} ft.` : 'No building outline here, so it allows 100 ft to cross a floor.'} Each floor up or down adds ${r.rise} ft${r.rise === 25 ? ', the figure for a house' : ''}.${lay.known ? '' : ' Number of floors is not on record: tap the right one.'}`), el('p', 'src', `Hose is rounded up, with 10% extra for bends. Staging follows our SOG 3(c) and 5(b) and the North Hunterdon Fire Alliance best practices ${rural ? '100.04, areas without hydrants' : '100.03, areas with hydrants'} (April 2017). Tell the other units if you set up differently. Ambulances stay out of the hot zone with a clear way out. Wires, parked cars, fences and soft ground do not show.${thin ? ' Street width was read off a 2025 aerial photo, good to about 2 ft.' : ''}`));
  const gone = el('button', 'back', 'Remove from the map'); gone.id = 'hoseoff'; gone.onclick = () => { closeCard(); map.pin(null); noHose(); }; out.push(more, gone);
  const e2 = w && !long && !own ? { x: w.h.x, y: w.h.y } : null, e3 = at3 ? at3 : second ? { x: second.h.x, y: second.h.y } : null, me = lay; lay = null; card(out); lay = me; map.pin(null); map.keep(shown ? [w.h] : []);
  map.over({ hose: { path: shown ? w.path : [], cross: shown ? w.cross : [], engine: f.engine, door: f.door, rigs: [['Engine 1', f.engine, 0], ['Tower', f.tower, 0], ...(e2 ? [['Engine 2', e2, 0]] : []), ...(e3 ? [[e3 === (f.rear || {}).spot ? 'Engine 3, squad' : 'Engine 3', e3, 0]] : []), ...(sideC && !(e3 && e3 === f.rear.spot) ? [['Squad', f.rear.spot, 0]] : []), ['Staging', st.spot, 1]] } });
  $('hosebtn').textContent = r.add ? `Hose: add ${lengths(r.add)}` : 'Hose and staging'; $('hosebtn').hidden = false;
  if (fit) { const p = [f.engine, f.door, ...(m < 1500 ? [st.spot] : []), ...(e3 && H.feet(e3, f.tower) < 900 ? [e3] : []), ...(shown && w.flat < 4000 ? w.path : [])], X = p.map(q => q.x), Y1 = p.map(q => q.y); frame(Math.min(...X), Math.min(...Y1), Math.max(...X), Math.max(...Y1)); }
}
/* Put a stretch of map in the part of the screen the card does not cover. */
function frame(x0, y0, x1, y1) {
  const s = map.state(), tall = innerHeight > innerWidth, side = Math.min(544, s.w * .58), w = tall ? s.w : s.w - side, h = tall ? s.h * .36 : s.h, m = Math.min(3, (w - 90) / Math.max(1, (x1 - x0) * book.squeeze * PLANS.YARD), (h - 90) / Math.max(1, (y1 - y0) * PLANS.YARD)), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
  map.go(x, y, m); const z = map.state().m * PLANS.YARD; tall ? map.go(x, y - s.h * .32 / z, 0) : map.go(x - side / 2 / (book.squeeze * z), y, 0);
}
function noHose() { lay = null; $('hosebtn').hidden = true; if (map) map.over({ hose: null }); }
