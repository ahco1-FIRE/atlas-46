/* Map views, major gas lines and railroad tracks. */
'use strict';
let wires = null; /* gas lines, tracks and crossings, from the company Drive */
async function linesReady() { const b = await ATLAS.plans.file('lines.json'); if (!b) return; const q = json(b), L = (list, get) => list.map(r => ({ ...get(r), r: [book.chain(r[r.length - 1])] })); wires = { gas: L(q.gas, r => ({ n: r[0], tel: r[1], sure: typeof r[2] === 'number' ? r[2] : 500 })), rail: L(q.rail, r => ({ n: r[0], line: r[1], main: r[2] })), cross: q.cross.map(c => ({ id: c[0], road: c[1], mile: c[2], who: c[3], tel: c[4], tel2: c[5], mph: c[6], x: c[7], y: c[8] })) }; map.wires(wires); }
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
/* ---- Map, Satellite, Hybrid, Topographic ---- */
const VIEWS = [['map', 'Map', 'Streets, buildings and house numbers'], ['sat', 'Satellite', 'The photo alone'], ['hybrid', 'Hybrid', 'The photo with roads and names'], ['topo', 'Topographic', 'Hills, slopes and heights']];
let mapView = 'map', land3 = null, canPhoto = false, canTopo = false;
async function viewsReady(photo) { canPhoto = photo; canTopo = TOPO.can() && new Set((await ATLAS.plans.status()).names).has('heights.bin'); let v = memory.get('atlas46-view') || (memory.get('atlas46-photo') === '1' ? 'hybrid' : 'map'); if ((v === 'sat' || v === 'hybrid') && !canPhoto || v === 'topo' && !canTopo) v = 'map'; $('view').hidden = !canPhoto && !canTopo; await setView(v); }
async function setView(v) {
  if (v === 'topo' && !land3) { say('Opening the hills...'); try { land3 = await TOPO.open(await ATLAS.plans.file('heights.bin')); map.topo(land3); $('note').hidden = true; } catch (err) { console.error(err); canTopo = false; v = 'map'; say('The hills could not be opened on this tablet.'); } }
  mapView = v; memory.set('atlas46-view', v); map.view(v); $('view').setAttribute('aria-pressed', v !== 'map'); viewList();
}
function viewList() { $('viewlist').replaceChildren(...VIEWS.filter(([id]) => id === 'map' || (id === 'topo' ? canTopo : canPhoto)).map(([id, name, what]) => { const b = el('button', '', name); b.append(el('small', '', what)); b.dataset.view = id; b.setAttribute('aria-pressed', id === mapView); b.onclick = () => { $('viewpick').hidden = true; setView(id); }; return b; })); }
/* Topographic: a tap on open ground says how high and how steep it is. */
function groundHere(x, y) { if (mapView !== 'topo' || !land3) return; const f = land3.at(x, y); if (f === null) return; const s = land3.slope(x, y, book.squeeze, PLANS.YARD); say(`Ground here: about ${Math.round(f).toLocaleString()} ft above sea level${s === null ? '' : s < 3 ? ', close to flat' : `, slope about ${s}%`}.`); }
