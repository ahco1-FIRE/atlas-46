/* What Recon says about major gas lines and railroad tracks. The lines themselves are drawn by atlas-map.js. */
'use strict';
let wires = null; /* gas lines, tracks and crossings, from the company Drive */
const dial = t => { const a = el('a', 'back away half', `Call ${t}`); a.href = 'tel:+1' + t.replace(/\D/g, ''); return a; };
/* Gas lines. `sure` is how far off the drawn line could be, in feet: 150 where the cleared strip or the trail shows on the state photos, 500 where nothing shows. */
const GASBOOK = 'Never use it to dig or to say a place is clear. The yellow marker on the ground has the name and the number: the marker is the final word.';
const howSure = g => g.sure <= 150 ? 'Good to about 150 ft: the cleared strip or trail over the line shows on the state photos here.' : 'ROUGH here: nothing on the photos shows the exact path. It can be off by 500 ft.';
const gasWhere = e => e.feet <= e.h.sure ? 'could be right here' : `about ${(Math.round(e.feet / 50) * 50).toLocaleString()} ft ${e.way}`;
const LOCALGAS = '800-492-4009';
/* The closest line of each company, only when it is close enough to matter. A gas or haz-mat call looks farther. */
function gasPart(a) {
  if (!wires) return null; const far = call === 'gas' ? 2640 : 1000, by = new Map(); wires.gas.forEach(g => { const e = book.edge(g, a.x, a.y); if (e.feet <= far && (!by.has(g.n) || by.get(g.n).m > e.m)) by.set(g.n, e); });
  const list = [...by.values()].sort((p, q) => p.m - q.m), local = call === 'gas' ? [fact('Local gas main or meter: Elizabethtown Gas', `Leak hotline ${LOCALGAS}`, 'Serves parts of Hunterdon County. Street mains are not on this map.', 'orange'), dial(LOCALGAS)] : []; if (!list.length) return local.length ? part('Gas company', local) : null;
  return part('Major gas line', list.map(e => { const b = el('button', 'back half', 'What to Tell Them'); b.dataset.gas = e.h.n; b.onclick = () => gasCard(e.h, a.x, a.y); return [fact(`${e.h.n}: ${gasWhere(e)}`, `Emergency ${e.h.tel}`, howSure(e.h), 'orange'), dial(e.h.tel), b]; }).flat(), local, el('p', 'src', `High-pressure transmission line. APPROXIMATE. ${GASBOOK}`));
}
/* One gas line: who owns it, who to call, what to say, what not to do. Opened by a tap on the line or from an address. */
function gasCard(g, x, y) {
  const e = book.edge(g, x, y), j = book.closest(x, y, 1500), P = book.D.places, by = j < 0 ? '' : `${book.meters(x, y, P.x[j], P.y[j]) < 25 ? 'At' : 'Near'} ${book.address(j)}`, tools = el('div', 'docs tools2'), zone = el('button', '', 'Danger Zone Here'), book2 = el('button', '', 'Guide 115: Natural Gas'); zone.id = 'gaszone'; book2.id = 'gasguide';
  zone.onclick = () => danger(x, y, by ? by[0].toLowerCase() + by.slice(1) : 'this spot'); book2.onclick = async () => { if (!await ergReady()) return say('The hazmat guide is not on this tablet yet. It loads by itself on Wi-Fi.'); const m = erg.m.find(q => q[0] === '1971' && /natural gas/i.test(q[2])) || ['1971', '115', 'Natural gas']; spill = { id: '1971', g: '115', names: [m[2]], green: false, place: { x, y, name: by || 'this spot' } }; stuffCard(); }; tools.append(zone, book2);
  card([head(`${g.n} Gas Line`.replace('Gas Gas', 'Gas').replace('(Enbridge) Gas', '(Enbridge)'), 'High-pressure natural gas transmission line'), fact(`Emergency, 24 hours: ${g.tel}`, 'Call county dispatch too.', '', 'red'), dial(g.tel),
    part('Tell them', fact(by || 'No address close by', gps(x, y), `${g.n} line ${gasWhere(e)}. Read them the name and number on the yellow marker if you can see one safely.`, 'blue')),
    part('Do not', fact('Do not touch any pipeline valve.', 'Closing the wrong one can make it worse. The company does it.', '', 'orange'), fact('Do not put out the pipeline fire.', 'Protect what is around it. Keep phones, engines and anything that sparks out of the gas.', '', 'orange'), el('p', 'src', 'From the Williams guide for emergency responders. The company has the final say on its own line.')),
    tools, part('How good is this line?', el('p', 'src', `${howSure(g)} ${GASBOOK}`))]); map.keep([]); aim(x, y, Math.max(.35, map.state().m));
}
/* A tap on or right next to a drawn gas line. */
function gasTap(x, y, m) { if (!wires || !on.has('gas')) return false; const best = wires.gas.map(g => book.edge(g, x, y)).sort((p, q) => p.m - q.m)[0]; if (!best || best.m * m > 14) return false; gasCard(best.h, x, y); return true; }
function railPart(a) {
  if (!wires) return null; const e = wires.rail.filter(r => r.main).map(r => book.edge(r, a.x, a.y)).sort((p, q) => p.m - q.m)[0]; if (!e || e.feet > (call === 'gas' ? 2640 : 1000)) return null;
  const c = book.nearest(wires.cross.filter(q => !e.h.n || q.who === e.h.n), a.x, a.y, 1, 16000)[0], tel = c && c.h.tel;
  return part('Railroad tracks', fact(`${[e.h.n, e.h.line].filter(Boolean).join(', ') || 'Railroad'}: ${e.feet < 60 ? 'right here' : off(e)}`, c ? `Tell them: crossing ${c.h.id}${c.h.mile ? `, milepost ${c.h.mile}` : ''}${c.h.road ? `, ${c.h.road}` : ', a private crossing'}, ${c.feet < 60 ? 'right here' : off(c)}` : '', [tel && `To stop trains call ${tel}.`, c && c.h.tel2 && `Also on the federal list: ${c.h.tel2}.`, c && c.h.mph && `Trains up to ${c.h.mph} mph here.`].filter(Boolean).join(' '), 'orange'), tel ? dial(tel) : null, el('p', 'src', 'Federal crossing list. The blue sign at the crossing has the ID and the number: the sign is the final word. Trains are not stopped until the railroad says so.'));
}
/* Topographic: a tap on open ground says how high and how steep it is. */
function groundHere(x, y) { const land3 = map.land(); if (ATLASMAP.views.now !== 'topo' || !land3) return; const f = land3.at(x, y); if (f === null) return; const s = land3.slope(x, y, book.squeeze, PLANS.YARD); say(`Ground here: about ${Math.round(f).toLocaleString()} ft above sea level${s === null ? '' : s < 3 ? ', close to flat' : `, slope about ${s}%`}.`); }
/* ---- Power lines of 34,500 volts and up. Smaller wires along the street are on no free map, and every card says so. ---- */
const POWERCO = { 'JCP&L': '888-544-4877', 'PSE&G': '800-436-7734' };
const bigLine = l => l.volts >= 1e5, kept10 = l => l.volts > 350000 ? 25 : l.volts > 200000 ? 20 : l.volts > 50000 ? 15 : 10; /* feet, OSHA 1926.1408 Table A */
const powerName = l => `${l.volts.toLocaleString()} volts${l.under ? ', buried' : bigLine(l) ? ', on towers' : ', on poles'}`, powerAt = e => e.feet <= 30 ? 'right here' : `about ${(Math.round(e.feet / 10) * 10).toLocaleString()} ft ${e.way}`;
const LOOKUP = 'Street wires under 34,500 volts are NOT on this map. Look up.';
/* The closest line of each size. Towers matter from farther away. */
function powerClose(x, y, big, small) { if (!wires || !wires.power) return []; const by = new Map(); wires.power.forEach(l => { const e = book.edge(l, x, y); if (e.feet <= (bigLine(l) ? big : small) && (!by.has(l.volts) || by.get(l.volts).m > e.m)) by.set(l.volts, e); }); return [...by.values()].sort((p, q) => p.m - q.m); }
function powerPart(a) {
  const list = powerClose(a.x, a.y, 300, 150); if (!list.length) return null;
  return part('Power line', list.map(e => { const b = el('button', 'back half', 'What to Do'); b.dataset.power = e.h.volts; b.onclick = () => powerCard(e.h, a.x, a.y); return [fact(`${powerName(e.h)}: ${powerAt(e)}`, e.h.under ? 'Do not dig or drive a stake near it.' : `Keep the aerial and ground ladders at least ${kept10(e.h)} ft away.`, e.h.n || '', 'orange'), b]; }).flat(), el('p', 'src', LOOKUP));
}
/* For a landing zone. */
function powerNear(x, y) { const e = powerClose(x, y, 1000, 1000).filter(q => !q.h.under)[0]; return e ? fact(`Power line: ${powerAt(e)}`, `${powerName(e.h)}. Tell the pilot.`, LOOKUP, 'red') : null; }
function powerCard(l, x, y) {
  const e = book.edge(l, x, y), j = book.closest(x, y, 1500), P = book.D.places, by = j < 0 ? 'No address close by' : `${book.meters(x, y, P.x[j], P.y[j]) < 25 ? 'At' : 'Near'} ${book.address(j)}`, tel = POWERCO[l.n] || POWERCO['JCP&L'];
  card([head(`${l.n || 'Power'} ${l.under ? 'Buried Line' : l.n ? 'Power Line' : 'Line'}`, powerName(l)), fact(`${l.n || 'JCP&L serves this area'}: ${tel}`, l.n ? 'Call county dispatch too.' : 'Our map does not name the owner of this line. Call county dispatch too.', '', 'red'), dial(tel),
    part('Tell them', fact(by, gps(x, y), `The line is ${powerAt(e)}. Read them the number on a pole or tower that is not damaged and is clear of any wire.`, 'blue')),
    l.under ? part('Do not', fact('Do not dig, drive a stake or open a vault.', 'Only the power company can say it is dead.', '', 'orange')) : part('If it is down or hanging', fact('Treat it as live.', 'Only the power company can say it is dead.', '', 'red'),
      fact('Stay back the full distance between two poles.', bigLine(l) ? 'On tower lines JCP&L says never closer than 100 ft.' : 'JCP&L says never closer than 30 ft.', 'Fences, guide rails, wet ground and puddles can be live too.', 'orange'), fact('Somebody in a car under a wire stays in the car.', 'If it is burning: jump clear with feet together, then shuffle away. Never touch the car and the ground at once.', '', 'orange')),
    l.under ? null : part('While you work near it', fact(`Keep the aerial and ground ladders at least ${kept10(l)} ft away.`, 'Count on sway and sag.', '', 'orange'), fact('No solid stream on or near it.', bigLine(l) ? 'Thick smoke under it can carry current to the ground.' : '', '', 'orange')),
    part('How good is this line?', el('p', 'src', `${LOOKUP} Drawn by OpenStreetMap volunteers${wires.powerDate ? `, copied ${nice(wires.powerDate)}` : ''}. ${bigLine(l) ? 'It matches the federal list of large lines.' : 'In a spot check on the 2025 state photos, 24 of 24 places had the line within about 25 ft.'} Advice from NIOSH 2002-112 and F2008-01, OSHA 1926.1408, JCP&L and PSE&G. The officer decides.`))].filter(Boolean)); map.keep([]); aim(x, y, Math.max(.35, map.state().m));
}
function powerTap(x, y, m) { if (!wires || !wires.power || !on.has('power')) return false; const best = wires.power.map(l => book.edge(l, x, y)).sort((p, q) => p.m - q.m)[0]; if (!best || best.m * m > 14) return false; powerCard(best.h, x, y); return true; }
