/* ATLAS Recon: type an address, get everything the company knows about it. Works with no internet once the directory is on the tablet. */
'use strict';
const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const memory = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* only a convenience */ } } };
/* How each kind looks, which button shows it, and which part of the card it belongs in. */
const Y = '#ffd23e', O = '#ff9a2e', R = '#ff4b4b', B = '#409cff', G = '#35c45f', W = '#f4f7f8', V = '#c79bff';
const KIND = {
  'Knox Box': ['access', 'K', 'square', Y, 'in'], 'Fire Alarm Control Panel': ['access', 'FA', 'square', R, 'in'], 'Locked Access Point': ['access', 'L', 'square', Y, 'in'], 'AED Location': ['access', 'AED', 'square', G, 'in'],
  'FDC': ['access', 'FDC', 'square', R, 'water'], 'Standpipe Connection': ['access', 'SP', 'square', R, 'water'], 'Sprinkler Valve Room': ['access', 'SV', 'square', R, 'water'], 'Gas Shutoff Valve': ['access', 'GAS', 'square', Y, 'in'],
  'Floor and Roof Truss Construction': ['hazard', 'FR', 'triangle', O, 'warn'], 'Roof Truss Construction': ['hazard', 'R', 'triangle', O, 'warn'], 'General Warning': ['hazard', '!', 'triangle', O, 'warn'], 'Danger': ['hazard', '!', 'triangle', R, 'warn'], 'Hazard': ['hazard', '!', 'triangle', R, 'warn'], 'Do Not Enter': ['hazard', 'X', 'triangle', R, 'warn'], 'Enter With Caution': ['hazard', '!', 'triangle', O, 'warn'], 'Road/Bridge Weight Restriction': ['hazard', 'WT', 'triangle', O, 'warn'], 'Bridge Height Restriction': ['hazard', 'HT', 'triangle', O, 'warn'], 'Road/Bridge Closure': ['hazard', 'X', 'triangle', R, 'warn'], 'Tower Site': ['hazard', 'T', 'triangle', Y, 'other'], 'Railroad Crossing': ['hazard', 'RR', 'triangle', Y, 'other'],
  'Solar Panel': ['solar', 'S', 'circle', V, 'warn'], 'Non-Hydrant Water Source': ['water', 'W', 'circle', B, 'water'], 'Foam monitor or connection': ['access', 'FM', 'square', R, 'water'], 'Fill site': ['water', 'F', 'circle', B, 'water'], 'Possible draft spot': ['water', '?', 'circle', '#8fd0ff', 'draft'], 'Airport or heliport': ['landing', 'H', 'circle', G, 'other'], 'Boat Launch Point': ['water', 'BL', 'circle', B, 'other'],
  'Helicopter Landing Zone': ['landing', 'H', 'square', G, 'other'], 'Highway Turnaround Point': ['landing', 'U', 'square', G, 'other'],
  'Electric substation': ['hazard', 'E', 'triangle', R, 'warn'], 'Highway exit': ['numbers', 'EX', 'circle', '#9fb0ba', 'other'], 'Chemicals on site': ['tanks', 'CH', 'square', O, 'tank'], 'Gate': ['sites', 'G', 'square', '#5ad1c8', 'other'], 'Radio or cell tower': ['sites', 'T', 'triangle', '#5ad1c8', 'other'], 'EV charging': ['sites', 'EV', 'square', '#5ad1c8', 'tank'], 'Propane fuel station': ['tanks', 'LP', 'square', O, 'tank'], 'Fire house': ['stations', 'FD', 'square', R, 'other'],
  'Park access': ['trails', 'PK', 'square', '#7be08f', 'trail'], 'Something else': ['plans', 'i', 'square', W, 'other'],
  'Pre-Plans': ['plans', 'P', 'square', W, 'other'], 'School': ['plans', 'SC', 'square', W, 'other'], 'Hospital/Medical Facility': ['plans', 'HO', 'square', W, 'other'], 'Fire Station': ['plans', 'FS', 'square', W, 'other'],
  'Underground fuel tanks': ['tanks', 'UT', 'square', O, 'tank'], 'Weight or height limit': ['hazard', 'WT', 'triangle', O, 'warn'], 'Railroad crossing ID': ['hazard', 'RR', 'triangle', Y, 'other'], 'School or day care': ['plans', 'SC', 'square', W, 'life'], 'Nursing home': ['plans', 'NH', 'square', W, 'life'],
  'Building/House Number': ['numbers', '#', 'circle', '#9fb0ba', 'other'], 'Mile/Road': ['numbers', 'M', 'circle', '#9fb0ba', 'other'] };
const FLOW = { blue: B, green: G, orange: O, red: R, none: W, dead: '#8a8f93' };
/* The ones along the bottom of the map, one tap each. Everything else is under More. */
const QUICK = ['hydrants', 'water', 'landing', 'access', 'hazard'], SHORT = { access: 'Knox, FDC', hazard: 'Hazards' };
const LAYERS = [['hydrants', 'Hydrants', 'H', 'circle', B], ['access', 'Knox, FDC, alarm', 'K', 'square', Y], ['hazard', 'Hazards, truss', '!', 'triangle', O], ['solar', 'Solar panels', 'S', 'circle', V], ['water', 'Fill sites', 'W', 'circle', B], ['plans', 'Preplans, schools', 'P', 'square', W], ['tanks', 'Fuel tanks, chemicals', 'UT', 'square', O], ['lines', 'High voltage, flood', '~', 'circle', '#d24bff'], ['landing', 'Landing zones', 'H', 'square', G], ['boxes', 'Box areas', '46', 'square', R], ['numbers', 'House and road notes', '#', 'circle', '#9fb0ba'], ['trails', 'Trails, park access', 'T', 'circle', '#7be08f'], ['sites', 'Gates, towers, EV charging', 'EV', 'square', '#5ad1c8'], ['stations', 'Fire houses', 'FD', 'square', R]];
const kindOf = m => KIND[m.kind] || ['hazard', '!', 'triangle', O, 'other'];
let book = null, map = null, stamp = '', on = new Set((memory.get('atlas46-show') || 'hydrants water').split(' ')); /* a calm map to start: everything at an address shows by itself when that address is opened */

/* ---- opening the directory ---- */
const json = b => JSON.parse(new TextDecoder().decode(b));
async function load() {
  const s = await ATLAS.plans.status();
  if (book) { await pins(); if (s.stamp !== stamp && !s.busy) { stamp = s.stamp; say('Recon was updated. It shows the next time you open this screen.'); } return; }
  const [a, b] = await Promise.all([ATLAS.plans.file('index.json'), ATLAS.plans.file('map.json')]);
  if (book) return; const added = await ATLAS.pins.list(); if (book) return;
  if (!a || !b) {
    $('stage').hidden = $('ask').hidden = true; $('empty').hidden = false; $('link').hidden = s.linked; $('fetch').hidden = !s.linked || s.busy;
    $('why').textContent = !s.linked ? 'This tablet is not linked to the company Drive yet, so Recon is empty.' : 'The map and preplans are not on this tablet yet. They come from the company Drive the first time it is on Wi-Fi, and then work with no signal.';
    $('howfar').textContent = s.busy ? `Loading: ${s.have} of ${s.need || 'all'} files` : s.problem ? s.problem.message : s.linked && s.need === 0 && s.time ? 'There are no preplans in the company Drive yet.' : ''; return;
  }
  stamp = s.stamp; book = PLANS.open(json(a)); added.forEach(book.place); $('empty').hidden = true; $('stage').hidden = $('ask').hidden = false;
  const drawing = json(b); book.streets(drawing); chart = drawing; map = PlanMap($('map'), book, drawing, { group: m => m.kind ? kindOf(m)[0] : 'hydrants', symbol: m => { if (!m.kind) { const f = PLANS.flow(m); return { shape: 'circle', fill: m.src && !m.pin ? '#d9c7a0' : FLOW[f], text: 'H', cross: f === 'dead' }; } const k = kindOf(m); return { text: m.st ? String(m.st) : k[1], shape: k[2], fill: k[3] }; }, tap, picture });
  { const h = book.D.hydrants.filter(q => !q.src), all = h.length ? h : book.D.hydrants; if (all.length) map.start(Math.min(...all.map(q => q.x)), Math.min(...all.map(q => q.y)), Math.max(...all.map(q => q.x)), Math.max(...all.map(q => q.y))); } /* open on the district, not on all five miles around it */
  map.sun(memory.get('atlas46-sun') === '1'); $('sun').setAttribute('aria-pressed', memory.get('atlas46-sun') === '1'); map.fit(); $('map').dataset.low = $('quick').offsetHeight; map.layers(on);
  await walksReady().catch(() => {}); landReady().catch(() => {}); setTimeout(hoses, 700); /* so the first address card opens quickly */
  await sky().catch(() => {});
  document.fonts.ready.then(() => map.draw());
  /* Field Notes can hand over the address and the type of call. */
  const want = new URLSearchParams(location.hash.slice(1)); if (CALLS[want.get('call')]) call = want.get('call'); if (want.has('back')) { $('backnotes').href = 'reports.html' + (/^#[\w=&-]*$/.test(want.get('back')) ? want.get('back') : ''); $('backnotes').hidden = false; } if (want.get('q')) { $('q').value = want.get('q'); look(); if (results.length && results[0].place >= 0 && results[0].rank < 100) pick(results[0]); } self.planMap = map; self.planBook = book;
}
/* Aerial photos. The button is only there when the photos are on this tablet. A file holds many squares, so the last few files stay open. */
const packs = new Map(); let ready = new Set();
async function sky() {
  const f = await ATLAS.plans.file('photos.json'); if (!f) { $('photo').hidden = true; return; } const a = json(f), t = {}; ready = new Set((await ATLAS.plans.status()).names);
  for (const n in a.t) { t[n] = new Map(); a.t[n].forEach(([i, j, p, o, z]) => { if (ready.has(a.files[p])) t[n].set(i + '_' + j, [a.files[p], o, z]); }); } if (!Object.values(t).some(q => q.size)) { $('photo').hidden = true; return; }
  $('photo').hidden = false; const yes = memory.get('atlas46-photo') === '1'; $('photo').setAttribute('aria-pressed', yes); map.air({ year: a.year, dx: a.dx, dy: a.dy, span: { b: .5, a: 1, h: 2, c: 4 }, t }, yes);
}
async function picture([name, from, size]) {
  let p = packs.get(name); if (p) packs.delete(name); else p = ATLAS.plans.file(name); packs.set(name, p); if (packs.size > 5) packs.delete(packs.keys().next().value);
  const b = await p.catch(() => null); if (!b) packs.delete(name); return b ? new Blob([new Uint8Array(b, from, size)], { type: 'image/webp' }) : null;
}
/* Pins from other tablets come in on Wi-Fi. Ones taken off go away. */
async function pins() { const list = await ATLAS.pins.list(), have = new Map(book.pinned().map(m => [m.pin, m])), want = new Set(list.map(p => p.id)); let n = 0; for (const id of have.keys()) if (!want.has(id)) { book.unplace(id); n++; } for (const p of list) { const m = have.get(p.id); if (m && m.checked !== !!p.checked) { m.checked = !!p.checked; n++; } if (m && !m.photo && p.photo) m.photo = true; if (!m) { book.place(p); n++; } } if (n && map) map.draw(); }
let noteTimer; function say(t) { $('note').textContent = t; $('note').hidden = false; clearTimeout(noteTimer); noteTimer = setTimeout(() => { $('note').hidden = true; }, 5000); }

/* ---- search ---- */
let results = [], busy = 0;
function look() {
  const t = $('q').value; $('clear').hidden = !t; $('found').scrollTop = 0; if (!book) return;
  if (t.trim().length < 2) { $('found').hidden = true; return; }
  results = book.search(t); $('found').hidden = false;
  $('found').replaceChildren(...results.map((r, k) => {
    const li = el('li'), b = el('button'), place = r.place >= 0 ? `${book.address(r.place)}, ${book.townOf(r.place)}` : '';
    b.append(el('span', '', r.title || place.split(', ')[0]));
    const small = r.spot ? r.spot.on ? 'Location. Tap to go there.' : `Off this map: ${from46(r.spot.x, r.spot.y)}` : r.street != null ? `${r.towns.slice(0, 3).join(', ')}. ${r.count} address${r.count > 1 ? 'es' : ''}. Type the house number first.` : r.trail ? ['Trail', r.trail.color && r.trail.color + ' markers', r.trail.park].filter(Boolean).join(', ') : r.item && r.item.st ? r.item.a : r.sign ? `${r.sign.what || 'Business'}${r.sign.addr ? ', ' + r.sign.addr : ''}` : r.zone ? 'Box area' : r.hydrant ? `Hydrant, ${r.hydrant.addr || ''}` : r.title && place ? place : r.item ? `${r.item.kind}${r.item.a ? ', ' + r.item.a.split(',').slice(0, 2).join(',') : ''}` : book.townOf(r.place);
    b.append(el('small', '', small)); if (r.place >= 0 && book.known(r.place)) b.append(el('small', 'hot', 'Company information on file'));
    b.onclick = () => pick(r); li.append(b); return li;
  }), ...(results.length ? [] : [el('p', '', 'Nothing found. Check the spelling, or leave off Road or Street. You can also find it on the map.')]));
}
function pick(r) {
  busy++; $('q').blur(); if (r.spot && !r.spot.on) return say(`That location is off this map. It is ${from46(r.spot.x, r.spot.y)}.`); $('found').hidden = true; const D = book.D;
  if (r.spot) return openPoint(r.spot.x, r.spot.y, { coord: true, title: r.title }); if (r.item && r.item.st) return openStation(r.item, 1.4);
  if (r.place >= 0) return openPlace(r.place, 1.4);
  if (r.item) return r.item.p >= 0 ? openPlace(r.item.p, 1.4) : openSpot(r.item.x, r.item.y, r.item, 1.4);
  if (r.trail) { const p = r.trail.r[0], i = (p.length >> 2) * 2; on.add('trails'); layers(); return openSpot(p[i], p[i + 1], { path: r.trail }, .9); }
  if (r.sign) return openSpot(r.sign.x, r.sign.y, r.sign, 1.4);
  if (r.hydrant) return openSpot(r.hydrant.x, r.hydrant.y, r.hydrant, 1.4);
  if (r.zone) { on.add('boxes'); layers(); const n = r.zone.p.length / 2, x = r.zone.p.filter((_, k) => !(k % 2)).reduce((a, b) => a + b) / n, y = r.zone.p.filter((_, k) => k % 2).reduce((a, b) => a + b) / n; map.go(x, y, .15); return card(zoneCard(r.zone)); }
  const rows = r.only || book.rows[r.street], P = D.places, mid = rows[rows.length >> 1]; closeCard(); map.pin(null); map.go(P.x[mid], P.y[mid], .5); say(`${D.streets[r.street]}. Tap a house, or type its number.`);
}

/* ---- the card ---- */
function aim(x, y, m) { map.pin({ x, y }); const s = map.state(), tall = innerHeight > innerWidth; map.go(x, y, m ? Math.max(m, .8) : 0); const z = map.state().m * PLANS.YARD; tall ? map.go(x, y - s.h * .3 / z, 0) : map.go(x - Math.min(544, s.w * .58) / 2 / (book.squeeze * z), y, 0); }
const keep = (a, ...more) => map.keep([...a.here.filter(m => !m.same && m.kind !== 'Solar Panel'), ...a.beside.map(r => r.item).filter(m => !m.src), ...a.hydrants.slice(0, 2).map(r => r.h), ...more.filter(m => m && (m.kind || m.flow !== undefined))]);
function openPlace(j, m) { const a = routed(book.about(j)); keep(a); card(placeCard(a)); aim(a.x, a.y, m); }
function openSpot(x, y, thing, m) { if (thing && thing.st) return openStation(thing, m); const a = book.about(-1, x, y); keep(a, thing); card(placeCard(a, thing)); aim(x, y, m); }
function tap(x, y, hits, m) {
  busy++; if (!$('ruler').hidden) return mark(hits.length ? hits[0].x : x, hits.length ? hits[0].y : y);
  $('toolbox').hidden = true;
  if (hits.length) { const h = hits[0]; if (h.st) return openStation(h); return h.kind && h.p >= 0 ? openPlace(h.p) : openSpot(h.x, h.y, h); }
  const j = m > .25 ? book.closest(x, y, Math.min(60, 40 / m)) : -1; if (j >= 0) return openPlace(j); if (m > .25) { closeCard(); map.pin(null); } else map.zoom(2.2, ...map.spot(x, y));
}
const hoseButton = (a, title) => { const b = el('button', 'hosego', 'Hose estimate'); b.id = 'hosehere'; b.onclick = () => hose(a.j, a.x, a.y, a.town ? `${title}, ${a.town}` : title); return b; };
function card(parts) { if (lay) noHose(); if (!$('ruler').hidden) off2(); adding(false); $('toolbox').hidden = true; $('layerbox').hidden = true; $('card').replaceChildren(...parts); $('card').hidden = false; $('card').scrollTop = 0; document.body.classList.add('carded'); }
function closeCard() { $('card').hidden = true; document.body.classList.remove('carded'); if (map) map.keep([]); }
function head(title, sub) { const t = el('div'), b = el('button', 'back', 'Map'), d = el('div'); t.id = 'cardtop'; b.onclick = () => { closeCard(); if (map) map.draw(); }; b.id = 'cardclose'; d.append(el('h2', '', title), el('p', '', sub)); t.append(d, b); return t; }
function part(title, ...kids) { const s = el('section', 'part'); s.append(el('h3', '', title), ...kids.flat().filter(Boolean)); return s; }
function fact(b, span, small, cls = '') { const d = el('div', 'fact ' + cls); d.append(el('b', '', b)); if (span) d.append(el('span', '', span)); if (small) d.append(el('small', '', small)); return d; }
const words = m => [m.t && m.t !== m.kind ? m.t : '', m.n].filter(Boolean).join('. ');
/* The same warning on thirty solar pins is one warning. */
function bundle(list) { const by = new Map(); for (const m of list) { const w = words(m) + (m.kind !== 'Solar Panel' || m.lost ? m.away || '' : ''); if (!by.has(m.kind)) by.set(m.kind, new Map()); const g = by.get(m.kind); g.set(w, (g.get(w) || 0) + 1); } return [...by].map(([k, g]) => [k, [...g].filter(([w]) => w).map(([w, n]) => w + (n > 1 ? ` (${n} pins)` : '')).slice(0, 6)]); }
const off = r => r.road ? `${r.feet.toLocaleString()} ft by the road, ${r.way}` : `${r.feet.toLocaleString()} ft ${r.way}`;
function hydrant(h, r) { const f = PLANS.flow(h); return fact(`${h.pvt ? 'PRIVATE. ' : ''}${/\d/.test(h.flow || '') ? h.flow : 'Hydrant'}${r ? ', ' + off(r) : ''}${h.ok ? '' : ' - ' + h.s.toUpperCase()}`, [h.t, (h.addr || '').split(',')[0]].filter(Boolean).join(', '), [h.outlets && `${h.outlets} outlets`, h.size, h.thread && `Thread: ${h.thread}`, h.turn && !/not selected/i.test(h.turn) && `Opens ${h.turn.toLowerCase()}`, h.main && `Main: ${h.main.replace(/_/g, ' ')}`, h.cross && `Near ${h.cross}`, h.notes, from(h)].filter(Boolean).join('. '), h.src && !h.pin ? 'none' : f); }
function docButtons(list) {
  const g = el('div', 'docs'), seen = new Set();
  for (const [label, n] of list) { const d = book.D.docs[n]; if (!d || seen.has(label + n)) continue; seen.add(label + n); const b = el('button', '', label); b.onclick = () => openDoc(d, label, b); g.append(b); } return g.children.length ? g : null;
}
const iar = () => el('p', 'src', `From IamResponding, copied ${nice(book.D.iar)}. Check it on scene.`), nice = d => { if (!d) return 'date not known'; const [y, m, k] = d.split('-').map(Number); return new Date(y, m - 1, k || 1).toLocaleDateString('en-US', k ? { month: 'long', day: 'numeric', year: 'numeric' } : { month: 'long', year: 'numeric' }); };
/* What each kind of call needs, most urgent first. Whatever is left out is one tap away under Everything. */
const CALLS = {
  all: ['Everything', 'warn this papers in water open plan life building signs tanks road trail landing other near'],
  fire: ['Fire', 'warn this papers in water open plan life building signs tanks'],
  alarm: ['Alarm', 'in warn this plan papers life hydrant building signs'],
  crash: ['Crash', 'warn this road landing papers hydrant trail tanks near'],
  gas: ['Gas, haz-mat', 'warn this tanks papers plan life in road signs hydrant building'],
  brush: ['Brush fire', 'warn this trail open water landing road papers']
};
let call = 'all', shown = null;
function chooser() { const g = el('div', 'chips calls'); for (const k in CALLS) { const b = el('button', '', CALLS[k][0]); b.type = 'button'; b.dataset.call = k; b.setAttribute('aria-pressed', call === k); b.onclick = () => { call = k; card(placeCard(...shown)); }; g.append(b); } return g; }
/* Every fact from a public list says which list and how old. */
const from = m => m.pin ? `${m.src}. ${m.checked ? 'Checked.' : 'Not checked yet.'}` : m.src ? `${m.src}. Not checked by an officer.` : '';
const item = (m, r, cls) => fact(r ? `${m.kind}, ${off(r)}` : m.kind === 'Building/House Number' ? 'Name or note' : m.kind, words(m) + (r ? '' : m.away || ''), from(m), cls);
const onlyIar = list => list.some(m => !m.src) ? iar() : null;
const gps = (x, y) => { const la = book.D.from[1] + y / 1e5, lo = -(book.D.from[0] + x / 1e5), dm = v => `${Math.floor(v)}\u00b0${((v % 1) * 60).toFixed(2)}'`; return `${la.toFixed(5)}, -${lo.toFixed(5)}\nHelicopter: N${dm(la)} W${dm(lo)}`; };
const between = c => { if (!c || !c.corners.length) return ''; const s = k => `${k.name} (${off(k)})`; return c.corners.length > 1 ? `Between ${s(c.corners[0])} and ${s(c.corners[1])}` : `Near ${s(c.corners[0])}`; };
function placeCard(a, thing) {
  shown = [a, thing]; const me = thing && thing.me ? thing : null; if (me) thing = null;
  const all = a.here.filter(m => !m.same); if (thing && thing.kind && !all.includes(thing)) all.unshift(thing);
  /* Say so when a pin sits well away from the address it is filed under. */
  a.here.forEach(m => { const d = book.meters(a.x, a.y, m.x, m.y); m.lost = d > 300; m.away = d > 90 ? ` [pin is ${(Math.round(d * PLANS.FEET / 50) * 50).toLocaleString()} ft ${book.compass(a.x, a.y, m.x, m.y)} of the address]` : ''; });
  const beside = a.beside.filter(r => !all.includes(r.item)), is = p => all.filter(m => kindOf(m)[4] === p), part_ = {}, f = a.facts, D = book.D;
  const cross = book.cross(a.x, a.y, a.j >= 0 ? D.streets[D.places.s[a.j]] : '', a.j >= 0 ? 400 : 150);
  const sign = thing && thing.what !== undefined ? thing : null; if (sign) thing = null; const path = thing && thing.path; if (path) thing = null;
  const title = me ? me.title || 'My location' : sign ? sign.t : path ? path.t : a.title || (thing ? thing.kind ? words(thing).split('. ')[0] || thing.kind : 'Hydrant ' + thing.t : 'This spot'), box = a.zones.map(z => z.n).join(', ');
  const top = head(title, [a.landmark || (a.signs.length === 1 ? a.signs[0][1] : ''), sign && sign.addr, path && path.park, a.town || (me && me.town) || (thing && (thing.a || thing.addr) || '').split(',').slice(0, 2).join(','), a.units ? `${a.units} units` : '', box].filter(Boolean).join(' · '));

  if (me || cross) { const s = el('section', 'part'); if (me) { s.append(fact(cross ? `On or near ${cross.road}` : 'No named road close by', between(cross), me.coord ? '' : `Position good to about ${Math.round(me.far * PLANS.FEET)} ft`, 'blue'), fact(me.coord ? 'The same spot, other ways' : 'Give this to dispatch or a helicopter', gps(a.x, a.y))); if (me.close >= 0) { const g = el('div', 'rows'), b = el('button', '', `Closest address: ${book.address(me.close)}, ${me.closeBy}. Tap to open it`); b.id = 'closest'; b.onclick = () => openPlace(me.close, 1.4); g.append(b); s.append(g); } } else if (between(cross)) s.append(el('p', 'cross', between(cross))); if (s.children.length) part_.cross = s; }
  const warn = [...a.plans.flatMap(p => p.alert.map(t => [`${p.name} (${p.date})`, t])), ...bundle(is('warn')).map(([k, t]) => [k, t.join('\n')])];
  if (a.power) warn.push(['High-voltage line', `About ${off(a.power)}. ${a.power.h.volts ? a.power.h.volts + ',000 volts. ' : ''}National map, not exact.`]);
  if (a.station && !is('warn').includes(a.station.h)) warn.push([`Electric substation, ${off(a.station)}`, `${words(a.station.h)}. ${from(a.station.h)}`]);
  if (a.flood) warn.push(['Flood zone', `FEMA zone ${a.flood}`]);
  if (warn.length) { const s = el('section', 'part'); warn.forEach(([k, t]) => { const w = el('div', 'warn'); w.append(el('b', '', k)); if (t) w.append(t); s.append(w); }); part_.warn = s; }
  if (thing && !thing.kind) part_.this = part('This hydrant', hydrant(thing), thing.pin ? null : iar());
  const snaps = [...new Set([...(thing ? [thing] : []), ...all, ...hs1(a, thing)])].filter(m => m.pin && m.photo); if (snaps.length) { const g = el('div', 'snaps'); snaps.forEach(m => snap(m, g)); part_.snaps = g; }
  if (thing && thing.pin || all.some(m => m.pin)) { const mine = (thing && thing.pin ? [thing] : all.filter(m => m.pin)).filter(m => m.own === tablet); if (mine.length) part_.mine = part('Added with this tablet', mine.map(m => { const b = el('button', 'back', `Take off the map: ${m.kind || 'Hydrant'}`); b.dataset.pin = m.pin; let sure = 0; b.onclick = async () => { if (!sure++) { b.textContent = 'Tap again to take it off'; return; } await ATLAS.pins.drop({ id: m.pin }); await pins(); closeCard(); map.pin(null); say('Taken off. Other tablets follow on Wi-Fi.'); }; return b; })); }
  /* Box cards: the fire card for a fire, the rescue card for a crash. */
  const side = call === 'crash' ? /fire/i : ['fire', 'alarm'].includes(call) ? /rescue/i : null;
  const papers = docButtons([...a.plans.flatMap(p => p.d.map(([l, n]) => [`${p.name}: ${l}`, n])), ...all.flatMap(m => m.d.map(([l, n]) => [l, n])), ...a.zones.flatMap(z => z.d.filter(([l]) => !side || !side.test(l)).map(([l, n]) => [l.includes(z.n.replace(/\D/g, '')) ? l : `${z.n} ${l}`, n]))]); if (papers) part_.papers = part('Plans and box cards', papers);
  const way = is('in'); if (way.length) part_.in = part('Getting in', way.map(m => item(m)), onlyIar(way));
  /* Water */
  const wet = is('water'), hs = a.hydrants.filter(r => r.h !== thing), feed = () => wet.map(m => item(m, null, /Water Source|Fill site/.test(m.kind) ? 'blue' : 'red')), plugs = [...feed(), ...hs.map(r => hydrant(r.h, r)), ...a.dead.filter(r => r.h !== thing).map(r => hydrant(r.h, r))];
  const note = hs.some(r => r.road) ? 'Hydrant distances follow the edge of the road. Tap Hose for the lengths to pull.' : 'Distances are straight lines, not hose lays.';
  if (D.hydrants.length) { if (plugs.length) part_.water = part('Water', plugs, el('p', 'src', note), iar()); if (hs.length || wet.length) part_.hydrant = part('Closest hydrant', feed(), hs.slice(0, 1).map(r => hydrant(r.h, r)), el('p', 'src', note), iar()); }
  const open = [], w = a.water.find(r => !wet.includes(r.h)); if (w && (call === 'brush' || !hs.length || hs[0].feet > 1000)) open.push(item(w.h, w, 'blue')); if (a.pond && (call === 'brush' || !hs.length || hs[0].feet > 1000)) open.push(fact(`${a.pond.h.t || 'Pond or lake'}, ${off(a.pond)}`, `${a.pond.h.acres >= 10 ? Math.round(a.pond.h.acres).toLocaleString() : a.pond.h.acres.toFixed(1)} acres`, 'State water map, 2020. Nobody has checked depth or whether an engine can reach it.', 'blue')); if (call === 'brush' || !hs.length || hs[0].feet > 1000) a.draft.forEach(r => open.push(item(r.h, r, 'blue'))); if (open.length) part_.open = part('Water without a hydrant', open);
  /* The company's own older preplans */
  if (a.plans.length) { const s = el('div', 'part'); for (const p of a.plans) { const dl = el('dl', 'facts'); p.f.forEach(([k, v]) => dl.append(el('dt', '', k), el('dd', '', v))); s.append(part(p.name, el('p', 'src old', `Company preplan, ${p.date}. OUT OF DATE: walk it again.`), dl)); } part_.plan = s; }
  const life = [...is('life').map(m => item(m)), ...(['gas', 'all'].includes(call) ? a.people.map(r => item(r.h, r)) : [])]; if (life.length) part_.life = part('People who may need help', life);
  const tank = [...is('tank').map(m => item(m, null, 'orange')), ...a.tanks.map(r => item(r.h, r, 'orange'))]; if (tank.length) part_.tanks = part('Fuel, chemicals and charging', tank);
  if (f && (f.stories || f.use || f.year || f.code) || a.area) { const dl = el('dl', 'facts'), row = (k, v) => v && dl.append(el('dt', '', k), el('dd', '', v)), g = f || {}; row('Use', [g.use, g.exact && g.exact[0] + g.exact.slice(1).toLowerCase()].filter(Boolean).join(': ')); row('Stories', g.stories); row('Walls', g.wall); row('Built', g.year || ''); if (!g.wall) row('Tax code', g.code); row('Roof outline', a.area ? `About ${(Math.round(a.area / 50) * 50).toLocaleString()} sq ft` : '');
    part_.building = part('Building', dl, el('p', 'src', `STARTER: ${f ? `state tax record, ${nice(D.tax)}` : ''}${f && a.area ? '. ' : ''}${a.area ? 'Outline from FEMA aerial mapping, closest building to the address' : ''}. No officer has checked it.`)); }
  const names = a.signs.length || sign ? [...a.signs.map(r => fact(r[1], [r[2], r[4] && `Unit ${r[4]}`, r[3]].filter(Boolean).join(', '))), sign && fact(sign.t, [sign.what, sign.phone].filter(Boolean).join(', '))].filter(Boolean) : []; if (names.length) { const p = part(sign ? 'Listed here' : names.length > 1 ? `Listed at this address: ${names.length}` : 'Listed at this address', names.slice(0, 8)); if (names.length > 8) { const b = el('button', 'back', `Show all ${names.length}`); b.onclick = () => b.replaceWith(...names.slice(8)); p.append(b); } p.append(el('p', 'src', `Public business list (Overture Maps), December 2026. Some may have moved or closed.${sign ? ' The exact address could not be matched, so the pin may be off.' : ''}`)); part_.signs = p; }
  const road = [...a.marks.map(r => item(r.h, r)), ...a.tracks.map(r => item(r.h, r)), ...a.limits.filter(r => !all.includes(r.h)).map(r => item(r.h, r, 'orange'))]; if (road.length) part_.road = part('Roads, bridges and tracks', road, onlyIar([...a.marks, ...a.tracks, ...a.limits].map(r => r.h)));
  if (a.landing.length) part_.landing = part('Landing zones', a.landing.map(r => item(r.h, r, 'green')), onlyIar(a.landing.map(r => r.h)));
  const other = is('other').filter(m => !['Helicopter Landing Zone', 'Mile/Road', 'Highway exit', 'Railroad crossing ID', 'Railroad Crossing'].includes(m.kind)); if (other.length) part_.other = part('Also on the map here', other.map(m => item(m)), onlyIar(other));
  const way2 = [...a.trails.map(e => fact(`${e.h.t}${e.feet > 30 ? ', ' + off(e) : ', right here'}`, [e.h.color && (e.h.color === 'Unmarked' ? 'No trail markers' : `${e.h.color} trail markers`), e.h.ground && `${e.h.ground} surface`, e.h.park].filter(Boolean).join(', '), '', 'green')), ...a.parks.filter(r => !all.includes(r.h)).map(r => fact(`${r.h.t}, ${off(r)}`, r.h.n)), ...is('trail').map(m => fact(m.t, m.n))]; if (way2.length) part_.trail = part('Trails and park access', way2, el('p', 'src', 'NJ DEP parks map. Not checked by an officer.'));
  if (beside.length) { const g = el('div', 'rows'); beside.slice(0, 6).forEach(r => { const b = el('button', '', `${r.item.kind}, ${off(r)}. ${words(r.item)}`); b.onclick = () => tap(r.item.x, r.item.y, [r.item], 1); g.append(b); }); part_.near = part('Within 200 feet', g); }
  if (path) { part_.first = part_.trail; delete part_.trail; }
  return [top, part_.cross, part_.first, part_.snaps, chooser(), walkPart(a), hoseButton(a, title), helpers(a.x, a.y, title, a), ...CALLS[call][1].split(' ').map(k => part_[k]), part_.mine].filter(Boolean);
}
/* Pinned hydrants close to this spot can have a photo too. */
const hs1 = (a, thing) => (a.close || a.hydrants).filter(r => r.h.pin && r.h !== thing && r.feet < 500).map(r => r.h);
async function snap(m, g) {
  const b = await ATLAS.plans.file('pin-' + m.pin); if (!b) return; const url = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })), k = el('button', 'snap'), i = el('img'), name = [CALLED[m.kind] || m.kind || 'Hydrant', m.n || m.notes].filter(Boolean).join('. ');
  i.alt = name; i.onload = () => URL.revokeObjectURL(url); i.src = url; k.dataset.photo = m.pin; k.append(i, el('span', '', name)); k.onclick = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = [URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))]; doc = { at: 0, label: name }; $('viewer').hidden = false; $('vname').textContent = name; page(0); }; g.append(k);
}
/* ---- fire houses: for standbys and covering another town ---- */
const from46 = (x, y) => { const h = book.home46; if (!h) return 'outside the area on this map'; const m = book.meters(h.x, h.y, x, y) / 1609.344; return m < .2 ? 'our own station' : `${m.toFixed(1)} miles ${book.compass(h.x, h.y, x, y)} of our station`; };
function openStation(m, z) {
  const c = book.cross(m.x, m.y, '', 150), near = c ? `On ${c.road}${c.corners.length ? '. ' + between(c) : ''}` : '', s = el('div', 'docs tools2'), out = [head(`Station ${m.st}`, m.t)];
  out.push(part('Where it is', fact(m.a.split(',')[0], [m.a.split(', ').slice(1).join(', '), near].filter(Boolean).join('\n'), '', 'red'), m.st === 46 ? null : fact(from46(m.x, m.y), 'Straight line. The drive is longer.'), fact('Location', gps(m.x, m.y))));
  if (m.p >= 0) { const b = el('button', '', 'What we know here'); b.onclick = () => openPlace(m.p, 1.4); s.append(b); } if (navigator.onLine) { const a = away('Driving directions', `https://www.google.com/maps/dir/?api=1&destination=${(book.D.from[1] + m.y / 1e5).toFixed(6)},${(book.D.from[0] + m.x / 1e5).toFixed(6)}`); a.classList.add('half'); s.append(a); } if (s.children.length) out.push(s);
  out.push(el('p', 'src', `${m.src}. Placed from the state address list.`)); map.keep([m]); card(out); map.keep([m]); aim(m.x, m.y, z);
}
function stationList() {
  const g = el('div', 'rows'), all = el('button', 'back', 'Show them all on the map'); all.id = 'allhouses'; all.onclick = () => { closeCard(); on.add('stations'); layers(); const l = book.stations, X = l.map(m => m.x), Y1 = l.map(m => m.y), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y1), y1 = Math.max(...Y1), s = map.state(); map.pin(null); map.go((x0 + x1) / 2, (y0 + y1) / 2, Math.min(s.w / ((x1 - x0) * book.squeeze), (s.h - 90) / (y1 - y0)) / PLANS.YARD * .9); };
  book.stations.forEach(m => { const b = el('button', 'house'); b.append(el('b', '', m.st), el('span', '', m.t)); b.lastChild.append(el('small', '', `${m.a}. ${from46(m.x, m.y)}`)); b.dataset.house = m.st; b.onclick = () => openStation(m, 1.4); g.append(b); });
  card([head('Fire houses', 'Hunterdon County and close neighbors'), all, g]);
}
function zoneCard(z) { return [head(z.n, 'Box area'), docButtons(z.d) ? part('Box cards', docButtons(z.d))   : null, iar()].filter(Boolean); }

/* ---- reading a document ---- */
let doc = null, urls = [], view = { k: 1, x: 0, y: 0, fit: 1 };
async function openDoc(d, label, b) {
  const bytes = await ATLAS.plans.file(d.f); if (!bytes) { say('That document is not on this tablet yet. It loads by itself on Wi-Fi.'); b.disabled = true; return; }
  const pages = PLANS.pages(bytes.slice(d.o, d.o + d.z)); if (!pages.length) return say('That document did not load right. It is fetched again on Wi-Fi.');
  urls.forEach(u => URL.revokeObjectURL(u)); urls = pages.map(p => URL.createObjectURL(p)); doc = { at: 0, label }; $('viewer').hidden = false; $('vname').textContent = label; page(0);
}
function page(k) { doc.at = k; $('vimg').onload = fitPage; $('vimg').onerror = () => { if (doc) say('This page could not be opened.'); }; $('vimg').src = urls[k]; $('vpage').textContent = `${k + 1} of ${urls.length}`; $('vprev').disabled = !k; $('vnext').disabled = k === urls.length - 1; }
function place() { const b = $('vbox').getBoundingClientRect(), i = $('vimg'), w = i.naturalWidth * view.k, h = i.naturalHeight * view.k; view.x = w <= b.width ? (b.width - w) / 2 : Math.min(0, Math.max(b.width - w, view.x)); view.y = h <= b.height ? (b.height - h) / 2 : Math.min(0, Math.max(b.height - h, view.y)); i.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`; }
function fitPage() { const b = $('vbox').getBoundingClientRect(), i = $('vimg'); if (!i.naturalWidth) return; view = { x: 0, y: 0, k: Math.min(b.width / i.naturalWidth, b.height / i.naturalHeight) }; view.fit = view.k; place(); }
function closeDoc() { $('viewer').hidden = true; $('vimg').removeAttribute('src'); urls.forEach(u => URL.revokeObjectURL(u)); urls = []; doc = null; }
(() => { const v = $('vbox'), down = new Map(); let last = 0, moved = 0;
  const grow = (f, x, y) => { const k = Math.min(view.fit * 8, Math.max(view.fit, view.k * f)), r = k / view.k; view.x = x - (x - view.x) * r; view.y = y - (y - view.y) * r; view.k = k; place(); };
  const at = e => { const b = v.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  v.addEventListener('pointerdown', e => { v.setPointerCapture(e.pointerId); if (!down.size) moved = 0; down.set(e.pointerId, at(e)); });
  v.addEventListener('pointermove', e => { const was = down.get(e.pointerId); if (!was) return; const now = at(e), o = [...down.entries()].find(([k]) => k !== e.pointerId); moved += Math.hypot(now[0] - was[0], now[1] - was[1]); if (o) { const q = o[1], a = Math.hypot(was[0] - q[0], was[1] - q[1]), b = Math.hypot(now[0] - q[0], now[1] - q[1]); if (a > 10) grow(b / a, (now[0] + q[0]) / 2, (now[1] + q[1]) / 2); } else { view.x += now[0] - was[0]; view.y += now[1] - was[1]; place(); } down.set(e.pointerId, now); });
  const up = e => { const p = at(e); down.delete(e.pointerId); if (moved < 10 && !down.size && e.type === 'pointerup') { if (Date.now() - last < 350) { view.k > view.fit * 1.2 ? fitPage() : grow(3, ...p); last = 0; } else last = Date.now(); } }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); v.addEventListener('wheel', e => { e.preventDefault(); grow(Math.exp(-e.deltaY / 400), ...at(e)); }, { passive: false }); addEventListener('resize', () => { if (doc) fitPage(); }); })();
$('vclose').onclick = closeDoc; $('vprev').onclick = () => page(doc.at - 1); $('vnext').onclick = () => page(doc.at + 1);

/* ---- buttons ---- */
function layers() {
  memory.set('atlas46-show', [...on].join(' ')); if (map) map.layers(on);
  const flip = id => { on.has(id) ? on.delete(id) : on.add(id); layers(); }, key = ([id, name, t, shape, color], label) => { const b = el('button'), k = el('span', 'key ' + shape, t.slice(0, 2)); k.style.background = color; b.append(k, label || name); b.dataset.layer = id; b.setAttribute('aria-pressed', on.has(id)); b.onclick = () => flip(id); return b; };
  $('layerlist').replaceChildren(...LAYERS.map(l => key(l)));
  const none = el('button', '', on.size ? 'All off' : 'All on'); none.id = 'alloff'; none.onclick = () => { on = on.size ? new Set() : new Set(LAYERS.map(l => l[0])); layers(); };
  const more = el('button', '', 'More'); more.id = 'layers'; more.setAttribute('aria-pressed', [...on].some(id => !QUICK.includes(id))); more.onclick = () => { closeCard(); $('layerbox').hidden = false; };
  $('quick').replaceChildren(none, ...QUICK.map(id => { const l = LAYERS.find(x => x[0] === id); return key(l, SHORT[id]); }), more);
}
/* ---- tools: measure, and the danger zone ---- */
const feetOf = (x1, y1, x2, y2) => book.meters(x1, y1, x2, y2) * PLANS.FEET, big = f => f < 2640 ? `${Math.round(f).toLocaleString()} ft` : `${(f / 5280).toFixed(f < 10560 ? 2 : 1)} miles`;
function helpers(x, y, name, a1) { const g = el('div', 'docs tools2'), a = el('button', '', 'Measure from here'), b = el('button', '', 'Danger zone here'); a.id = 'measurehere'; b.id = 'dangerhere'; a.onclick = () => { closeCard(); measure([{ x, y }]); map.go(x, y, Math.max(.9, map.state().m)); }; b.onclick = () => danger(x, y, name); g.append(a, b); if (a1 && a1.j >= 0) g.append(walkButton(a1)); return g; }
let line = [];
function measure(first) { off2(); line = first || []; map.pin(null); $('ruler').hidden = false; document.body.classList.add('adding'); rule(); }
function mark(x, y) { line.push({ x, y }); rule(); }
function rule() {
  let f = 0; for (let k = 1; k < line.length; k++) f += feetOf(line[k - 1].x, line[k - 1].y, line[k].x, line[k].y);
  $('rulerline').textContent = line.length < 2 ? line.length ? 'Now tap where it ends.' : 'Tap where it starts.' : `${Math.round(f).toLocaleString()} ft: ${Math.ceil(Math.round(f) / 100)} length${f > 100 ? 's' : ''} of 5-inch`;
  $('rulerhelp').textContent = line.length < 2 ? 'Tap a hydrant to start right on it.' : 'Tap each turn to follow the road. Measured flat on the map, 100 ft lengths. Add some for slack.'; $('ruleundo').disabled = $('ruleclear').disabled = !line.length; $('rulerline').dataset.feet = Math.round(f); map.over({ path: line });
}
function off2() { $('toolbox').hidden = $('ruler').hidden = true; line = []; if (map) map.over({ path: [] }); adding(false); }
$('toolbtn').onclick = () => { closeCard(); $('found').hidden = $('layerbox').hidden = true; $('toolbox').hidden = false; }; $('toolno').onclick = () => { $('toolbox').hidden = true; };
$('measure').onclick = () => measure(); $('ruleundo').onclick = () => { line.pop(); rule(); }; $('ruleclear').onclick = () => { line = []; rule(); }; $('ruledone').onclick = off2;
$('walklist').onclick = () => { location.href = 'walk.html'; };
$('placard').onclick = () => { $('toolbox').hidden = true; placard(null); };
$('danger').onclick = () => { $('toolbox').hidden = true; aimAt((x, y) => { const j = book.closest(x, y, 60); danger(x, y, j >= 0 ? 'near ' + book.address(j) : 'this spot'); }); };
const RINGS = [['150 ft', 150], ['330 ft', 330], ['1,000 ft', 1000], ['1/2 mile', 2640], ['1 mile', 5280]]; let ring = null;
function danger(x, y, name, feet = 0, haz = null) {
  const area = haz && haz.down && haz.from != null ? plume(x, y, feet, haz.down, (haz.from + 180) % 360) : null;
  ring = { x, y, name, feet, haz }; map.over({ ring: feet ? { x, y, r: feet / PLANS.FEET, wide: haz && haz.down && !area ? haz.down * 1609.344 : 0, area: area && area.shape } : null }); $('ringbtn').hidden = !feet; $('ringbtn').textContent = `Danger zone: ${big(feet)}`;
  const set = f => danger(x, y, name, f), chips = el('div', 'chips'), own = el('input'), go = el('button', 'back', 'Set'), row = el('div', 'ownfeet'); chips.id = 'rings';
  RINGS.forEach(([t, f]) => { const b = el('button', '', t); b.setAttribute('aria-pressed', f === feet); b.onclick = () => set(f); chips.append(b); });
  own.type = 'text'; own.inputMode = 'numeric'; own.id = 'ownfeet'; own.placeholder = 'Other distance in feet'; own.setAttribute('aria-label', 'Other distance in feet'); if (feet && !RINGS.some(r => r[1] === feet)) own.value = feet; go.id = 'setfeet'; go.onclick = () => { const f = parseInt(own.value.replace(/\D/g, ''), 10); f >= 10 && f <= 26400 ? set(f) : say('Type a distance from 10 to 26,400 feet.'); }; own.onkeydown = e => { if (e.key === 'Enter') go.click(); }; row.append(own, go);
  const out = [head('Danger zone', name === 'My location' ? 'Around this tablet' : name), part('How far?', chips, row, haz ? null : el('p', 'src', 'Look up the placard, or use the distance command gives you.'))];
  const plac = el('button', 'hosego', haz ? `Back to ${haz.what}` : 'Look up a placard'); plac.id = 'ringplacard'; plac.onclick = () => haz ? haz.back() : placard({ x, y, name }); out.splice(1, 0, plac);
  if (haz) { out.splice(1, 0, fact(haz.what, `Isolate ${say5(feet)} in all directions.${haz.down ? `\nProtect ${haz.down < .5 ? Math.round(haz.down * 5280).toLocaleString() + ' ft' : +haz.down.toFixed(2) + ' miles'} downwind.` : ''}`, '', 'red')); if (haz.down) { const w = el('div', 'chips winds'); w.id = 'winds'; ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].forEach((t, k) => { const b = el('button', '', t); b.setAttribute('aria-pressed', haz.from === k * 45); b.onclick = () => danger(x, y, name, feet, { ...haz, from: haz.from === k * 45 ? null : k * 45 }); w.append(b); }); const kids = [el('p', 'cross', 'Wind is coming FROM the'), w]; if (area) { const q = withinShape(area.shape); kids.push(fact(`${q.count.toLocaleString()} address${q.count === 1 ? '' : 'es'} downwind`, q.people.map(m => m.t).join('\n'), '', 'orange')); } else kids.push(el('p', 'src', 'Until you pick the wind, the dashed circle shows how far it could go in any direction.')); out.splice(2, 0, part('Downwind', kids)); } }
  const air = el('section', 'part'); air.id = 'air'; air.hidden = true; out.push(air); LIVE.wind().then(w => { if (!w) return; air.replaceChildren(el('h3', '', 'Wind right now'), windFact(w)); air.hidden = false; });
  if (feet) {
    const q = book.inside(x, y, feet), n = v => v.toLocaleString(), more = (list, k = 12) => { const show = list.slice(0, k); if (list.length > k) { const b = el('button', 'back', `Show all ${list.length}`); b.onclick = () => b.replaceWith(...list.slice(k)); show.push(b); } return show; };
    const near = r => `${r.h.t}, ${off(r)}`;
    out.push(part('Inside the circle', fact(`${n(q.count)} address${q.count === 1 ? '' : 'es'}`, [q.units > q.count && `${n(q.units)} counting apartments and units`, q.business && `${n(q.business)} commercial or industrial`].filter(Boolean).join(', '), '', 'red')));
    if (q.people.length) out.push(part('People who may need help', q.people.map(r => fact(near(r), [r.h.kind, r.h.n].filter(Boolean).join('. '), from(r.h), 'orange'))));
    if (q.stations.length || q.tanks.length) out.push(part('Power, fuel and chemicals inside', more([...q.stations, ...q.tanks].map(r => fact(near(r), r.h.kind, from(r.h), 'orange')), 6)));
    if (q.roads.length) out.push(part('Roads that cross the edge', el('p', 'cross', q.roads.map(r => r.name).join(', '))));
    if (q.streets.length) out.push(part('Streets inside', more(q.streets.map(s => fact(`${s.street}: ${s.count}`, s.count > 1 ? `From ${s.from} to ${s.to}, ${s.town}` : `Number ${s.from}, ${s.town}`)))));
    out.push(el('p', 'src', 'Counted from the state address list. A building on the edge can be partly inside.')); const b = el('button', 'back', 'Remove the circle'); b.id = 'ringoff'; b.onclick = () => { noRing(); closeCard(); }; out.push(b);
  }
  card(out); const s = map.state(), tall = innerHeight > innerWidth, w = tall ? s.w : s.w - Math.min(544, s.w * .58), h = tall ? s.h * .36 : s.h, far1 = Math.max(feet, haz && haz.down ? haz.down * 5280 : 0), m = feet ? Math.min(w, h) * .92 / (2 * far1 / PLANS.FEET) : Math.max(.5, Math.min(1, s.m)); map.pin({ x, y }); map.go(x, y, m); const z = map.state().m * PLANS.YARD; tall ? map.go(x, y - s.h * .32 / z, 0) : map.go(x - Math.min(544, s.w * .58) / 2 / (book.squeeze * z), y, 0);
}
function noRing() { ring = null; map.over({ ring: null }); $('ringbtn').hidden = true; map.pin(null); }
$('hosebtn').onclick = () => { if (lay) hoseCard(true); };
$('hosetool').onclick = () => { $('toolbox').hidden = true; aimAt((x, y) => { const j = book.closest(x, y, 60); hose(j, x, y, j >= 0 ? `${book.address(j)}, ${book.townOf(j)}` : 'This spot'); }); };
$('ringbtn').onclick = () => danger(ring.x, ring.y, ring.name, ring.feet, ring.haz);

/* ---- wind, for the danger zone only. With no internet it is simply not there. Everything else live is on the Conditions screen. ---- */
const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), away = (text, url) => { const a = el('a', 'back away', text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
const windFact = w => fact(w.speed ? `From the ${w.from || 'changing directions'}, ${w.speed} mph${w.gust ? `, gusts ${w.gust}` : ''}` : 'Calm', '', `${w.place}, ${clock(w.at)}. It can be different where you are.`, 'blue');
$('houses').onclick = stationList;
$('photo').onclick = () => { const yes = memory.get('atlas46-photo') !== '1'; memory.set('atlas46-photo', yes ? '1' : ''); $('photo').setAttribute('aria-pressed', yes); map.air(null, yes); if (yes && map.state().m < .15) say('Zoom in to see the photos.'); };

/* ---- add to the map: put the cross on it, say what it is, save. Works with no signal. ---- */
const ADD = ['Hydrant', 'Fill site', 'Helicopter Landing Zone', 'Knox Box', 'FDC', 'Fire Alarm Control Panel', 'Gas Shutoff Valve', 'Floor and Roof Truss Construction', 'Solar Panel', 'Hazard', 'Locked Access Point', 'Something else'], CALLED = { 'Helicopter Landing Zone': 'Landing zone', 'Fire Alarm Control Panel': 'Alarm panel', 'Gas Shutoff Valve': 'Gas shutoff', 'Floor and Roof Truss Construction': 'Truss roof or floor', 'Solar Panel': 'Solar panels', 'Locked Access Point': 'Locked gate or door' };
const CAPS = [['Blue', '1500+ GPM by cap color'], ['Green', '1000-1499 GPM by cap color'], ['Orange', '500-999 GPM by cap color'], ['Red', '< 500 GPM by cap color'], ['No color', '']];
let tablet = '', gpsFix = null;
function adding(yes) { $('adder').hidden = $('cross').hidden = !yes; document.body.classList.toggle('adding', yes); }
let aimed = null, unaimed = null;
$('add').onclick = () => { $('toolbox').hidden = true; aimAt(addForm); };
/* The cross: move the map under it, then say it is here. */
function aimAt(then, back) { aimed = then; unaimed = back || null; closeCard(); $('found').hidden = $('layerbox').hidden = true; gpsFix = null; map.pin(null); const s = map.state(); if (s.m < 1.2) map.zoom(1.2 / s.m); adding(true); }
$('addno').onclick = () => { adding(false); if (unaimed) unaimed(); };
$('addme').onclick = () => { say('Finding this tablet. It works best outdoors.'); navigator.geolocation.getCurrentPosition(p => { const x = (p.coords.longitude - book.D.from[0]) * 1e5, y = (p.coords.latitude - book.D.from[1]) * 1e5; if (!book.reach(x, y)) return say('This tablet is outside the area on this map.'); if ($('adder').hidden) return; gpsFix = { x, y, far: p.coords.accuracy }; map.me(gpsFix); map.go(x, y, 2.2); say(`Good to about ${Math.round(p.coords.accuracy * PLANS.FEET)} ft. Move the map if the cross is off.`); }, () => say('No position. Move the map by hand.'), { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 }); };
$('addhere').onclick = () => { unaimed = null; const s = map.state(); adding(false); aimed(s.cx, s.cy); };
function addForm(x, y) {
  let kind = '', cap = '', photo = null; const P = book.D.places, j = book.closest(x, y, 90), where = j >= 0 ? `${book.address(j)}, ${book.townOf(j)}` : '', moved = gpsFix ? book.meters(x, y, gpsFix.x, gpsFix.y) : 1e9, close = book.nearest(book.D.hydrants, x, y, 1, 25)[0];
  const row = book.cross(x, y, '', 150), near = row && row.corners.length ? `On or near ${row.road}, ${row.corners[0].feet} ft from ${row.corners[0].name}` : row ? `On or near ${row.road}` : '';
  const what = el('div', 'chips'), caps = el('div', 'chips'), note = el('textarea'), who = el('input'), save = el('button', 'pick', 'Save to the map'), dup = fact('There is already a hydrant here', close ? `${close.h.t || 'No number'}, ${off(close)}` : '', '', 'orange'); what.id = 'addkind'; caps.id = 'addcap'; note.id = 'addnote'; note.rows = 2; note.maxLength = 300; who.id = 'addwho'; who.maxLength = 60; who.autocomplete = 'off'; who.value = memory.get('atlas46-by'); save.id = 'addsave'; save.disabled = true; note.setAttribute('aria-label', 'Note'); who.setAttribute('aria-label', 'Your name'); note.placeholder = 'Side, code, color, anything that helps';
  const capPart = part('Cap color', caps); capPart.hidden = true; dup.hidden = true;
  const press = (g, b) => [...g.children].forEach(x => x.setAttribute('aria-pressed', x === b));
  ADD.forEach(k => { const b = el('button', '', CALLED[k] || k); b.dataset.kind = k; b.setAttribute('aria-pressed', false); b.onclick = () => { kind = k; press(what, b); capPart.hidden = k !== 'Hydrant'; dup.hidden = k !== 'Hydrant' || !close; save.disabled = false; }; what.append(b); });
  CAPS.forEach(([n, f]) => { const b = el('button', '', n); b.setAttribute('aria-pressed', false); b.onclick = () => { cap = f; press(caps, b); }; caps.append(b); });
  const got = el('p', 'src', ''), shown1 = el('img', 'taken'), shot = (label, camera) => { const l = el('label', 'back shot', label), i = el('input'); i.type = 'file'; i.accept = 'image/*'; if (camera) i.capture = 'environment'; i.onchange = () => { if (i.files[0]) { photo = i.files[0]; got.textContent = 'Photo added.'; const u = URL.createObjectURL(photo); shown1.onload = shown1.onerror = () => URL.revokeObjectURL(u); shown1.src = u; shown1.hidden = false; } }; l.append(i); return l; }, shots = el('div', 'shots'); shots.append(shot('Take a photo', true), shot('Upload a photo', false)); shown1.hidden = true; shown1.alt = 'Your photo';
  save.onclick = async () => { save.disabled = true; memory.set('atlas46-by', who.value.trim()); try {
    const p = await ATLAS.pins.add({ kind, flow: kind === 'Hydrant' ? cap : '', note: note.value.trim(), by: who.value.trim(), address: where, near, lat: +(book.D.from[1] + y / 1e5).toFixed(6), lng: +(book.D.from[0] + x / 1e5).toFixed(6), how: moved < 15 ? `Tablet GPS, good to ${Math.round(gpsFix.far * PLANS.FEET)} ft` : 'Placed by hand on the map' }, photo);
    await pins(); const m = book.pinned().find(q => q.pin === p.id), group = kindOf(m.kind ? m : { kind: 'x' })[0]; on.add(m.kind ? group : 'hydrants'); layers(); m.p >= 0 ? openPlace(m.p) : openSpot(m.x, m.y, m); say('Saved. Every tablet gets it on Wi-Fi.');
  } catch (err) { save.disabled = false; say(/quota|full/i.test(err.name + err.message) ? 'NOT saved. This tablet is out of space. Clear some space, then tap Save again.' : 'NOT saved. Tap Save again.'); console.error(err); } };
  card([head('Add to map', [where || 'No address close by', near].filter(Boolean).join(' · ')), part('Photo', shots, shown1, got), part('What is it?', what), dup, capPart, part('Note', note), part('Your name', who), save]); map.pin({ x, y });
}
$('layersdone').onclick = () => { $('layerbox').hidden = true; };
$('sun').onclick = () => { const s = memory.get('atlas46-sun') !== '1'; memory.set('atlas46-sun', s ? '1' : ''); $('sun').setAttribute('aria-pressed', s); map.sun(s); };
$('in').onclick = () => map.zoom(1.7); $('out').onclick = () => map.zoom(1 / 1.7);
/* My location: one tap, and everything around this tablet comes up. The position is taken fresh each time. */
function here(p, late) {
  const D = book.D, x = (p.coords.longitude - D.from[0]) * 1e5, y = (p.coords.latitude - D.from[1]) * 1e5; if (!book.reach(x, y)) return say('This tablet is outside the area on this map.');
  if (late) { map.me({ x, y, far: p.coords.accuracy }); return say('Found this tablet. Tap My location to go there.'); }
  openPoint(x, y, { far: p.coords.accuracy }); }
/* Any point: where it is in words, and everything around it. */
function openPoint(x, y, more) {
  const close = book.closest(x, y, 400), P = book.D.places, me = { me: true, close, town: close >= 0 ? book.townOf(close) : '', ...more }; if (close >= 0) me.closeBy = `${(Math.round(book.meters(x, y, P.x[close], P.y[close]) * PLANS.FEET / 10) * 10).toLocaleString()} ft ${book.compass(x, y, P.x[close], P.y[close])}`;
  $('note').hidden = true; $('found').hidden = true; if (!me.coord) map.me({ x, y, far: me.far }); const a = book.about(-1, x, y); keep(a); card(placeCard(a, me)); aim(x, y, 1.1); if (!me.coord) map.pin(null);
}
/* A position can take half a minute. If the officer has opened something else by then, only the blue dot moves. */
document.addEventListener('click', e => { if (e.target.id !== 'map') busy++; }, true);
$('where').onclick = () => { const mine = busy; if (!navigator.geolocation) return say('This tablet cannot find its position.'); say('Finding this tablet. It works best outdoors.'); navigator.geolocation.getCurrentPosition(p => here(p, mine !== busy), () => say('No position. Check that Location is on, go outside, or tap the map where you are.'), { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 }); };
$('q').addEventListener('input', look); $('q').addEventListener('focus', () => { if (book && $('q').value.trim().length > 1) look(); }); $('q').addEventListener('keydown', e => { if (e.key === 'Enter' && results.length && !$('found').hidden) pick(results[0]); });
$('clear').onclick = () => { $('q').value = ''; look(); closeCard(); if (map) map.pin(null); $('q').focus(); };
let broken = false; $('fetch').onclick = async () => { $('fetch').hidden = true; if (broken && navigator.onLine) { await ATLAS.plans.again(['index.json', 'map.json']).catch(() => {}); broken = false; } await ATLAS.plans.refresh(); load(); };
/* The tablet's own Back button closes what is on top first, the way every other app does, and only then leaves Recon. */
const tops = () => [['viewer', closeDoc], ['adder', () => adding(false)], ['ruler', off2], ['toolbox', () => { $('toolbox').hidden = true; }], ['layerbox', () => { $('layerbox').hidden = true; }], ['found', () => { $('found').hidden = true; $('q').blur(); }], ['card', () => { closeCard(); if (map) map.draw(); }]].filter(([id]) => !$(id).hidden);
let steps = 0; const watch = new MutationObserver(() => { while (steps < tops().length) { history.pushState({ recon: ++steps }, ''); } });
for (const id of ['viewer', 'adder', 'ruler', 'toolbox', 'layerbox', 'found', 'card']) watch.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
addEventListener('popstate', () => { steps = Math.max(0, steps - 1); const t = tops()[0]; if (t) t[1](); else history.back(); });
ATLAS.status().then(s => { tablet = s.tablet || ''; });
layers(); ATLAS.start(() => { load().catch(err => { broken = true; book = map = null; $('ask').hidden = $('viewer').hidden = true; $('empty').hidden = false; $('stage').hidden = true; $('why').textContent = 'Recon could not be opened on this tablet. Tap Try now on Wi-Fi.'; $('fetch').hidden = false; console.error(err); }); });
