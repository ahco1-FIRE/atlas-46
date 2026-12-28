/* ATLAS Recon, the Hose screen: 5-inch from the hydrant to the front of the building, and handline from the engine to every part of it. The math is in hose.js. */
'use strict';
let chart = null, ways = null, land = null, lay = null;
const hoses = () => ways ||= HOSE.open(book, chart);
/* Ground heights are a small file of their own. Without it, everything else still works. */
async function landReady() { const b = await ATLAS.plans.file('ground.bin'); if (b) try { land = HOSE.ground(b); } catch (err) { console.error(err); } }
/* On an address card, hydrants come in the order of the hose it takes to reach them, not in a straight line through someone's yard. */
function routed(a) {
  if (a.j < 0) return a; const f = hoses().front(a.j); if (!f) return a; const l = hoses().supply(f.engine, f.door, book.D.hydrants, { want: 3 }), near = hoses().beside(f, book.D.hydrants); if (!l.length && !near.length) return a;
  a.close = a.hydrants; const row = (r, road) => ({ h: r.h, m: r.flat / PLANS.FEET, feet: Math.ceil(r.flat / 10) * 10, way: book.compass(a.x, a.y, r.h.x, r.h.y), road }); a.hydrants = [...near.map(r => row(r, false)), ...l.filter(r => !near.some(q => q.h === r.h)).map(r => row(r, true))].sort((p, q) => p.m - q.m).slice(0, 3); return a;
}
const comma = n => n.toLocaleString(), lengths = (n, f) => `${n} length${n > 1 ? 's' : ''} of ${f} ft`;
function hose(j, x, y, name) {
  const f = hoses().front(j, x, y); if (!f) return say('No road close enough to lay hose from.');
  const facts = j >= 0 && book.D.places.f[j] >= 0 ? book.D.facts[book.D.places.f[j]] : null, known = facts ? parseFloat(facts[1]) || 0 : 0;
  lay = { j, name, f, known, stories: Math.max(1, Math.ceil(known || 2)), pick: null }; hoseCard(true);
}
function hoseCard(fit) {
  const { f } = lay, H = hoses(), r = H.inner(f, lay.stories), list = H.supply(f.engine, f.door, book.D.hydrants, { want: 4 }), w = list.find(q => q.h === lay.pick) || list[0] || null, D = book.D, out = [head('Hose', lay.name)];
  const both = el('div', 'both'), cell = (n, t) => { const c = el('div'); c.append(el('b', '', `${comma(n)} ft`), el('span', '', t)); both.append(c); }; cell(r.most, 'handline, every room'); if (w) cell(w.hose, '5-inch, hydrant to engine'); out.push(both);
  /* handline */
  const extra = r.short / 50, top = r.line ? fact(`Pull the ${r.line.name}`, 'It reaches every room.', '', 'green') : fact('The 250 ft crosslay is short', `Add ${lengths(extra, 50)} to reach every room.`, '', 'orange');
  const dl = el('dl', 'facts reachlist'); r.rows.forEach(q => dl.append(el('dt', '', q.name), el('dd', '', `${comma(q.hose)} ft`)));
  const floors = el('div', 'chips floors'); floors.id = 'floors'; [1, 2, 3, 4, 5].forEach(n => { const b = el('button', '', n === 1 ? '1 floor' : String(n)); b.setAttribute('aria-pressed', n === lay.stories); b.onclick = () => { lay.stories = n; hoseCard(); }; floors.append(b); }); if (lay.stories > 5) { const b = el('button', '', String(lay.stories)); b.setAttribute('aria-pressed', true); floors.append(b); }
  const move = el('div', 'docs tools2'), nudge = (text, id, key) => { const b = el('button', '', text); b.id = id; b.onclick = () => { const p = f[key]; aimAt((x, y) => { f[key] = { x, y }; if (key === 'engine') lay.pick = null; hoseCard(true); }, () => hoseCard(true)); map.go(p.x, p.y, 2.6); }; move.append(b); }; nudge('Move the engine', 'moveengine', 'engine'); nudge('Move the front door', 'movedoor', 'door');
  out.push(part('Handline from the engine', top, dl, floors, el('p', 'src', `Front door is about ${comma(r.set)} ft from the engine. ${r.size ? `Building is about ${r.size[0]} by ${r.size[1]} ft.` : 'No building outline here, so it allows 100 ft for each floor.'} ${lay.known ? '' : 'Number of floors is not on record: tap the right one.'} ${r.set > 150 ? 'If the engine can drive in closer, move it.' : ''}`), move));
  /* 5-inch */
  const flow = h => /\d/.test(h.flow || '') ? h.flow : '', named = h => h.t ? `Hydrant ${h.t}` : 'Hydrant', roads = c => { const n = new Map(); c.forEach(q => { const k = q.n || 'a side road'; n.set(k, (n.get(k) || 0) + 1); }); return [...n].map(([k, v]) => k + (v > 1 ? ` ${v === 2 ? 'twice' : v + ' times'}` : '')).join(', '); };
  if (w) {
    const kids = [fact(`${comma(w.hose)} ft of 5-inch`, [`${lengths(w.lengths, 100)}. ${named(w.h)}${w.h.pvt ? ' (PRIVATE)' : ''}`, flow(w.h)].filter(Boolean).join(', '), '', 'blue')];
    if (w.engines > 1) kids.push(fact(`Needs ${w.engines} engines`, `One engine carries about ${HOSE.CARRY.supply} ft.`, '', 'orange'));
    kids.push(w.cross.length ? fact(`Blocks ${roads(w.cross)}`, 'The hose has to cross here. It is marked on the map.', '', 'red') : fact('Does not block a street', '', '', 'green'));
    const a = land && land.feet(w.h.x, w.h.y), b = land && land.feet(f.door.x, f.door.y); if (a != null && b != null) { const d = Math.round(b - a), p = Math.round(Math.abs(d) * HOSE.PSI); kids.push(fact(Math.abs(d) < 5 ? 'About level with the hydrant' : `${Math.abs(d)} ft ${d > 0 ? 'uphill' : 'downhill'} from the hydrant`, p < 2 ? '' : d > 0 ? `Loses about ${p} psi to height` : `Gains about ${p} psi from height`)); }
    const others = list.filter(q => q !== w), near = H.beside(f, book.D.hydrants).filter(q => q.h !== w.h || q.hose < w.hose); if (others.length || near.length) { const g = el('div', 'rows'); g.id = 'otherplugs'; near.forEach(q => { const k = el('button', '', `${named(q.h)}: ${comma(q.hose)} ft${flow(q.h) ? `, ${flow(q.h)}` : ''}, if the engine drives in to the building`); k.onclick = () => { f.engine = q.park; lay.pick = q.h; hoseCard(true); }; g.append(k); }); others.forEach(q => { const k = el('button', '', `${named(q.h)}: ${comma(q.hose)} ft${flow(q.h) ? `, ${flow(q.h)}` : ''}${q.cross.length ? `. Blocks ${roads(q.cross)}` : '. No street blocked'}`); k.onclick = () => { lay.pick = q.h; hoseCard(true); }; g.append(k); }); kids.push(el('p', 'cross', 'Use a different hydrant'), g); }
    out.push(part('5-inch from the hydrant', kids));
  }
  const gone = el('button', 'back', 'Remove from the map'); gone.id = 'hoseoff'; gone.onclick = () => { closeCard(); map.pin(null); noHose(); };
  out.push(el('p', 'src', 'Estimates, rounded up. The 5-inch allows 10% extra for bends. Fences, walls, parked cars and room layout do not show. Look before you pull.'), gone);
  const me = lay; lay = null; card(out); lay = me; map.pin(null); map.keep(w ? [w.h] : []); map.over({ hose: { path: w ? w.path : [], cross: w ? w.cross : [], engine: f.engine, door: f.door } });
  $('hosebtn').textContent = `Hose: ${comma(r.most)} ft inside${w ? `, ${comma(w.hose)} ft of 5-inch` : ''}`; $('hosebtn').hidden = false;
  if (fit) { const p = [f.engine, f.door, ...(w && w.flat < 4000 ? w.path : [])], X = p.map(q => q.x), Y1 = p.map(q => q.y); frame(Math.min(...X), Math.min(...Y1), Math.max(...X), Math.max(...Y1)); }
}
/* Put a stretch of map in the part of the screen the card does not cover. */
function frame(x0, y0, x1, y1) {
  const s = map.state(), tall = innerHeight > innerWidth, side = Math.min(544, s.w * .58), w = tall ? s.w : s.w - side, h = tall ? s.h * .36 : s.h, m = Math.min(3, (w - 90) / Math.max(1, (x1 - x0) * book.squeeze * PLANS.YARD), (h - 90) / Math.max(1, (y1 - y0) * PLANS.YARD)), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
  map.go(x, y, m); const z = map.state().m * PLANS.YARD; tall ? map.go(x, y - s.h * .32 / z, 0) : map.go(x - side / 2 / (book.squeeze * z), y, 0);
}
function noHose() { lay = null; $('hosebtn').hidden = true; if (map) map.over({ hose: null }); }
