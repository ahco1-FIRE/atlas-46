/* Map views, major gas lines and railroad tracks. */
'use strict';
let wires = null; /* gas lines, tracks and crossings, from the company Drive */
async function linesReady() { const b = await ATLAS.plans.file('lines.json'); if (!b) return; const q = json(b), L = (list, get) => list.map(r => ({ ...get(r), r: [book.chain(r[r.length - 1])] })); wires = { gas: L(q.gas, r => ({ n: r[0], tel: r[1] })), rail: L(q.rail, r => ({ n: r[0], line: r[1], main: r[2] })), cross: q.cross.map(c => ({ id: c[0], road: c[1], mile: c[2], who: c[3], tel: c[4], tel2: c[5], mph: c[6], x: c[7], y: c[8] })) }; map.wires(wires); }
const dial = t => { const a = el('a', 'back away half', `Call ${t}`); a.href = 'tel:+1' + t.replace(/\D/g, ''); return a; };
/* The closest gas line and the closest tracks, only when they are close enough to matter. A gas or haz-mat call looks farther. */
function gasPart(a) {
  if (!wires) return null; const far = call === 'gas' ? 2640 : 1000, by = new Map(); wires.gas.forEach(g => { const e = book.edge(g, a.x, a.y); if (e.feet <= far && (!by.has(g.n) || by.get(g.n).m > e.m)) by.set(g.n, e); }); if (!by.size) return null;
  const list = [...by.values()].sort((p, q) => p.m - q.m); return part('Major gas line', list.map(e => [fact(e.feet <= 500 ? `${e.h.n}: could be right here` : `${e.h.n}: about ${(Math.round(e.feet / 100) * 100).toLocaleString()} ft ${e.way}`, `Emergency ${e.h.tel}`, '', 'orange'), dial(e.h.tel)]).flat(), el('p', 'src', 'High-pressure transmission line. The spot is APPROXIMATE and can be off by 500 ft. Never use it to dig or to say a place is clear. Look for the yellow markers: the name and number on them are the final word.'));
}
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
