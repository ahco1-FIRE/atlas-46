/* ATLAS Recon: type an address, get everything the company knows about it. Works with no internet once the directory is on the tablet. */
'use strict';
const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const memory = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* only a convenience */ } } };
/* The layers, symbols, views and data all come from atlas-map.js, the one map every app shares. */
const { kindOf, layers: LAYER } = ATLASMAP, on = LAYER.on;
let book = null, map = null, opened = false;

/* ---- opening the directory ---- */
const json = b => JSON.parse(new TextDecoder().decode(b));
async function load() {
  if (book) return void await ATLASMAP.check(); const s = await ATLAS.plans.status();
  const begin = $('stage').dataset; /* SizeUp opens this same map its own way */
  const m = await ATLASMAP.open($('map'), { tap, say, ...(begin.layers ? { start: { layers: begin.layers.split(' '), view: begin.view } } : {}), moved: () => whichBox(), quiet: () => !tops().length && ['finding', 'ringbtn', 'hosebtn'].every(id => $(id).hidden) && !$('q').value && $('backnotes').hidden,
    shown: q => { map = q; book = q.book; chart = q.drawing; $('who').hidden = !book.open.calls.length; $('empty').hidden = true; $('stage').hidden = $('ask').hidden = false; dockSize(); layers(); } }); if (!m && book) return;
  if (!m) {
    $('stage').hidden = $('ask').hidden = true; $('empty').hidden = false; $('link').hidden = s.linked; $('fetch').hidden = !s.linked || s.busy;
    $('why').textContent = !s.linked ? 'This tablet is not linked to the company Drive yet, so Recon is empty.' : 'The map and preplans are not on this tablet yet. They come from the company Drive the first time it is on Wi-Fi, and then work with no signal.';
    $('howfar').textContent = s.busy ? `Loading: ${s.have} of ${s.need || 'all'} files` : s.problem ? s.problem.message : s.linked && s.need === 0 && s.time ? 'There are no preplans in the company Drive yet.' : ''; return;
  }
  if (opened) return; opened = true; wires = map.lines(); $('view').hidden = !!self.SIZEUP && !ATLASMAP.views.any; boxWatch();
  await Promise.all([walksReady(), slimReady()]).catch(() => {}); landReady().catch(() => {}); setTimeout(hoses, 700); /* so the first address card opens quickly */
  /* Field Notes can hand over the address and the type of call. */
  const want = new URLSearchParams(location.hash.slice(1)); if (CALLS[want.get('call')]) call = want.get('call'); if (want.has('back')) { $('backnotes').href = 'reports.html' + (/^#[\w=&-]*$/.test(want.get('back')) ? want.get('back') : ''); $('backnotes').hidden = false; } if (!map.swapped) { /* after new data only the map comes back */ if (want.has('preplans')) showFiles(); else if (want.get('pre')) { const f = (await ATLASMAP.files() || []).find(q => q.id === want.get('pre')); if (f) f.j >= 0 ? openPlace(f.j, 1.4) : openSpot(f.x, f.y, f.docs[0], 1.4); } else if (want.get('box')) { const z = book.D.zones.find(q => q.n === want.get('box')); if (z) pick({ zone: z }); } else if (want.get('q')) { $('q').value = want.get('q'); look(); if (results.length && (results[0].place >= 0 || results[0].mile)) first(); } } self.planMap = map; self.planBook = book;
}
/* Every building with a preplan on file, marked on the map. */
function showFiles() { ATLASMAP.files().then(all => { if (!all || !all.length) return; const h = book.home46, close = h ? all.filter(q => book.meters(h.x, h.y, q.x, q.y) < 6500) : [], l = close.length ? close : all; /* open on the ones close to our station */ LAYER.add('preplans'); const X = l.map(q => q.x).sort((a, b) => a - b), Y = l.map(q => q.y).sort((a, b) => a - b), s = map.state(), x0 = X[0], x1 = X[X.length - 1], y0 = Y[0], y1 = Y[Y.length - 1]; map.go((x0 + x1) / 2, (y0 + y1) / 2, Math.min(1.1, s.w / Math.max(1, (x1 - x0) * book.squeeze), (s.h - 90) / Math.max(1, y1 - y0)) / PLANS.YARD * .9); say('Tap a P to open that building.'); }); }
/* Pins from other tablets come in on Wi-Fi. Ones taken off go away. */
const pins = () => ATLASMAP.check();
let noteTimer; function say(t, long = 5000) { $('note').textContent = t; $('note').hidden = false; clearTimeout(noteTimer); noteTimer = setTimeout(() => { $('note').hidden = true; }, long); }

/* ---- search ---- */
let results = [], busy = 0;
function look() {
  const t = $('q').value; $('clear').hidden = !t; $('found').scrollTop = 0; if (!book) return;
  if (t.trim().length < 2) { $('found').hidden = true; return; }
  results = book.search(t); $('found').hidden = false;
  $('found').replaceChildren(...results.map((r, k) => {
    const li = el('li'), b = el('button'), place = r.place >= 0 ? `${book.address(r.place)}, ${book.townOf(r.place)}` : '';
    b.append(el('span', '', r.title || place.split(', ')[0]));
    const small = r.mile ? `Mile marker${(c => c >= 0 ? ', ' + book.townOf(c) : '')(book.closest(r.mile.x, r.mile.y, 800))}` : r.spot ? r.spot.on ? 'Location. Tap to go there.' : `Off this map: ${from46(r.spot.x, r.spot.y)}` : r.street != null ? `${r.towns.slice(0, 3).join(', ')}. ${r.count} address${r.count > 1 ? 'es' : ''}. Type the house number first.` : r.trail ? ['Trail', r.trail.color && r.trail.color + ' markers', r.trail.park].filter(Boolean).join(', ') : r.item && r.item.st ? r.item.a : r.sign ? `${r.sign.what || 'Business'}${r.sign.addr ? ', ' + r.sign.addr : ''}` : r.zone ? 'Box Area' : r.hydrant ? `Hydrant, ${r.hydrant.addr || ''}` : r.title && place ? place : r.item ? `${r.item.kind}${r.item.a ? ', ' + r.item.a.split(',').slice(0, 2).join(',') : ''}` : book.townOf(r.place);
    b.append(el('small', '', small)); if (r.place >= 0 && book.known(r.place)) b.append(el('small', 'hot', 'Company information on file'));
    b.onclick = () => pick(r); li.append(b); return li;
  }), ...(results.length ? [] : [el('p', '', results.none || 'Nothing found. Check the spelling, or leave off Road or Street. You can also find it on the map.')]));
}
/* The same number and street can be in more than one town. Then nothing opens by itself, because it could be the wrong building. */
function first() {
  if (!book.exact($('q').value, results[0], results)) { $('q').blur(); const p = el('p', 'warn', results[0].away ? 'Not found in the town you typed. Check the town, then tap the right one.' : 'That exact address is not on the list. Check the number and the street. These are only close.'); p.id = 'twins'; $('twins')?.remove(); $('found').prepend(p); return; }
  const r = results[0], twin = r.place >= 0 && !r.title && results.some(q => q.place >= 0 && !q.title && q.rank < r.rank + 15 && book.townOf(q.place) !== book.townOf(r.place) && book.address(q.place).toUpperCase() === book.address(r.place).toUpperCase());
  const side = r.mile && results.length > 1, more = r.alias && results.some(q => q !== r && q.alias); if (!twin && !side && !more) return pick(r); $('q').blur(); const p = el('p', 'warn', side ? 'Which one? Tap it.' : more ? 'More than one road goes by that number. Tap the right one.' : 'More than one town has this address. Tap the right one.'); p.id = 'twins'; $('twins')?.remove(); $('found').prepend(p);
}
function pick(r) {
  busy++; $('q').blur(); if (r.spot && !r.spot.on) return say(`That location is off this map. It is ${from46(r.spot.x, r.spot.y)}.`); $('found').hidden = true; const D = book.D;
  if (r.mile) return openMile(r.mile); if (r.spot) return openPoint(r.spot.x, r.spot.y, { coord: true, title: r.title }); if (r.item && r.item.st) return openStation(r.item, 1.4);
  if (r.place >= 0) return openPlace(r.place, 1.4);
  if (r.item) return r.item.p >= 0 ? openPlace(r.item.p, 1.4) : openSpot(r.item.x, r.item.y, r.item, 1.4);
  if (r.trail) { const p = r.trail.r[0], i = (p.length >> 2) * 2; LAYER.add('trails'); return openSpot(p[i], p[i + 1], { path: r.trail }, .9); }
  if (r.sign) return openSpot(r.sign.x, r.sign.y, r.sign, 1.4);
  if (r.hydrant) return openSpot(r.hydrant.x, r.hydrant.y, r.hydrant, 1.4);
  if (r.zone) { LAYER.add('boxes'); const n = r.zone.p.length / 2, x = r.zone.p.filter((_, k) => !(k % 2)).reduce((a, b) => a + b) / n, y = r.zone.p.filter((_, k) => k % 2).reduce((a, b) => a + b) / n; card(boxCard(r.zone.n)); return middle(x, y, .15); }
  const rows = r.only || book.rows[r.street], P = D.places, mid = rows[rows.length >> 1]; closeCard(); map.pin(null); map.go(P.x[mid], P.y[mid], .5); say(`${D.streets[r.street]}. Tap a house, or type its number.`);
}

/* ---- the card: smaller, half, bigger. The spot it is about stays in the middle of what is left of the map. ---- */
let cardSize = 1;
function sized() { const c = $('card'), l = $('cardless'), m = $('cardmore'); c.dataset.size = cardSize; if (l) l.disabled = cardSize === 0; if (m) m.disabled = cardSize === 2; }
function resize(n) { n = Math.max(0, Math.min(2, n)); if (n === cardSize || $('card').hidden) return; const was = gap(), s = map.state(); cardSize = n; sized(); if (!n) $('card').scrollTop = 0; const now = gap(), z = s.m * PLANS.YARD; map.go(s.cx - (now.dx - was.dx) / (book.squeeze * z), s.cy + (now.dy - was.dy) / z, 0); }
/* A swipe on the title does the same as the two buttons. */
function swipe(t) { let at = null; t.addEventListener('pointerdown', e => { at = e.target.closest('button') ? null : e.clientY; if (at !== null) t.setPointerCapture(e.pointerId); }); t.addEventListener('pointerup', e => { if (at === null) return; const d = e.clientY - at; at = null; if (Math.abs(d) > 30) resize(cardSize + (d < 0 ? 1 : -1)); else if (!cardSize) resize(1); }); t.addEventListener('pointercancel', () => { at = null; }); }
/* The panels over the bottom bar. One at a time, and the same button closes it again. An open card steps down so the map can be seen. SizeUp uses only the map view one. */
const SHEETS = { showbox: 'show', closebox: 'nearbtn', viewpick: 'view', toolbox: 'toolbtn' };
function sheet(id) { for (const k in SHEETS) { const yes = k === id; $(k).hidden = !yes; $(SHEETS[k]).setAttribute('aria-expanded', yes); } if (id) { if (!$('layerbox').hidden) { $('layerbox').hidden = true; layers(); } $('found').hidden = true; resize(0); } }
/* The bar at the bottom: Recon's own, or the one SizeUp has. */
const low = () => (self.SIZEUP ? $('sizebar') : $('dock')).offsetHeight;
function dockSize() { const d = low(), st = $('stage').style; st.setProperty('--dock', d + 'px'); if (!self.SIZEUP) st.setProperty('--bar', $('bar').offsetHeight + 'px'); if ($('map').dataset.low !== String(d)) { $('map').dataset.low = d; if (map) map.draw(); } }
/* The part of the map nothing covers: how big it is, and how far its middle sits from the middle of the screen. */
function gap() {
  const s = map.state(), c = $('card'), tall = innerHeight > innerWidth, b = low(), btn = self.SIZEUP ? $('tools').offsetWidth + 12 : 0; /* and there, not under the buttons on the right */
  if (c.hidden || !tall && !cardSize) return { w: s.w - btn, h: s.h - b, dx: -btn / 2, dy: -b / 2 };
  if (tall) { const k = $('floodkey'), up = s.w < 600 && !k.hidden ? k.offsetTop + k.offsetHeight : 0 /* on a phone the flood warning takes the top */, h = Math.max(120, c.offsetTop - up); return { w: s.w - btn, h, dx: -btn / 2, dy: (2 * up + h - s.h) / 2 }; }
  const side = Math.min(c.offsetWidth, s.w - 160 - btn); return { w: s.w - side - btn, h: s.h - b, dx: (side - btn) / 2, dy: -b / 2 };
}
/* Put a spot in the middle of that part. */
function middle(x, y, m, g = gap()) { map.go(x, y, m); const z = map.state().m * PLANS.YARD; map.go(x - g.dx / (book.squeeze * z), y + g.dy / z, 0); }
function aim(x, y, m) { near.from = { x, y }; map.pin({ x, y }); middle(x, y, m ? Math.max(m, .8) : 0); }
const keep = (a, ...more) => map.keep([...a.here.filter(m => !m.same && m.kind !== 'Solar Panel'), ...a.beside.map(r => r.item).filter(m => !m.src), ...a.hydrants.slice(0, 2).map(r => r.h), ...more.filter(m => m && (m.kind || m.flow !== undefined))]);
function openPlace(j, m) { const a = routed(book.about(j)); keep(a); card(placeCard(a)); aim(a.x, a.y, m); near.from = { x: a.x, y: a.y, j, name: `${a.title}, ${a.town}` }; }
function openSpot(x, y, thing, m) { if (thing && thing.st) return openStation(thing, m); const a = book.about(-1, x, y); keep(a, thing); card(placeCard(a, thing)); aim(x, y, m); }
function tap(x, y, hits, m) {
  busy++; if (!$('ruler').hidden) return mark(hits.length ? hits[0].x : x, hits.length ? hits[0].y : y);
  sheet('');
  if (hits.length) { const h = hits[0]; if (h.st) return openStation(h); return h.kind && h.p >= 0 ? openPlace(h.p) : openSpot(h.x, h.y, h); }
  if (m > .1 && (powerTap(x, y, m) || gasTap(x, y, m))) return;
  const j = m > .25 ? book.closest(x, y, Math.min(60, 40 / m)) : -1; if (j >= 0) return openPlace(j); if (m > .25) { closeCard(); map.pin(null); noWay(); near.from = null; groundHere(x, y); } else map.zoom(2.2, ...map.spot(x, y));
}
function card(parts) { boxBack = null; if (lay) noHose(); noWay(); if (!$('ruler').hidden) off2(); adding(false); sheet(''); if ($('card').hidden || !cardSize) cardSize = 1; $('card').replaceChildren(...parts); $('card').hidden = false; sized(); $('card').scrollTop = 0; document.body.classList.add('carded'); }
function closeCard() { $('card').hidden = true; document.body.classList.remove('carded'); if (map) map.keep([]); }
function head(title, sub) { const t = el('div'), b = el('button', '', 'Close'), d = el('div'), step = (id, n, by) => { const q = el('button', '', n); q.id = id; q.setAttribute('aria-label', n); q.onclick = () => resize(cardSize + by); return q; }, up = step('cardmore', 'Bigger', 1), down = step('cardless', 'Smaller', -1), g = el('div'); g.id = 'cardsize'; t.id = 'cardtop'; swipe(t); b.onclick = () => { closeCard(); if (map) map.draw(); }; b.id = 'cardclose'; d.append(el('h2', '', title), el('p', '', sub)); g.append(down, up, b); t.append(d, g); return t; }
function part(title, ...kids) { const s = el('section', 'part'); s.append(el('h3', '', title), ...kids.flat().filter(Boolean)); return s; }
function fact(b, span, small, cls = '') { const d = el('div', 'fact ' + cls); d.append(el('b', '', b)); if (span) d.append(el('span', '', span)); if (small) d.append(el('small', '', small)); return d; }
const words = m => [m.t && m.t !== m.kind ? m.t : '', m.n].filter(Boolean).join('. ');
/* The same warning on thirty solar pins is one warning. */
function bundle(list) { const by = new Map(); for (const m of list) { const w = words(m) + (m.kind !== 'Solar Panel' || m.lost ? m.away || '' : '') + (m.open ? `\n${from(m)}` : ''); if (!by.has(m.kind)) by.set(m.kind, new Map()); const g = by.get(m.kind); g.set(w, (g.get(w) || 0) + 1); } return [...by].map(([k, g]) => [k, [...g].filter(([w]) => w).map(([w, n]) => w + (n > 1 ? ` (${n} pins)` : '')).slice(0, 6)]); }
const off = r => r.road ? `${r.feet.toLocaleString()} ft by the road, ${r.way}` : `${r.feet.toLocaleString()} ft ${r.way}`;
function hydrant(h, r) { const f = PLANS.flow(h); return fact(`${h.pvt ? 'PRIVATE. ' : ''}${/\d/.test(h.flow || '') ? h.flow : 'Hydrant'}${r ? ', ' + off(r) : ''}${h.ok ? '' : ' - ' + h.s.toUpperCase()}`, [h.t, (h.addr || '').split(',')[0]].filter(Boolean).join(', '), [h.outlets && `${h.outlets} outlets`, h.size, h.thread && `Thread: ${h.thread}`, h.turn && !/not selected/i.test(h.turn) && `Opens ${h.turn.toLowerCase()}`, h.main && `Main: ${h.main.replace(/_/g, ' ')}`, h.cross && `Near ${h.cross}`, h.notes, r && h.bad && badWords(h), from(h)].filter(Boolean).join('. '), h.src && !h.pin ? 'none' : f); }
const iar = () => el('p', 'src', `From IamResponding, copied ${nice(book.D.iar)}. Check it on scene.`), nice = d => { if (!d) return 'date not known'; const [y, m, k] = d.split('-').map(Number); return new Date(y, m - 1, k || 1).toLocaleDateString('en-US', k ? { month: 'long', day: 'numeric', year: 'numeric' } : { month: 'long', year: 'numeric' }); };
/* What each kind of call needs, most urgent first. Whatever is left out is one tap away under Everything. */
const CALLS = {
  all: ['Everything', 'warn drop power avoid papers in ways water open plan life building signs tanks pipe rail road land trail landing other near'],
  fire: ['Fire', 'warn drop power avoid papers in ways water open plan life building signs tanks'],
  alarm: ['Alarm', 'in ways warn drop avoid plan papers life hydrant building signs'],
  crash: ['Crash', 'warn power avoid rail road well landing papers hydrant trail tanks near'],
  gas: ['Gas, haz-mat', 'warn drop avoid pipe tanks well rail papers plan life in ways road signs hydrant building calls'],
  brush: ['Brush Fire', 'warn power avoid land trail water open landing pipe rail road papers']
};
let call = 'all', shown = null;
function chooser() { const g = el('div', 'chips calls'); for (const k in CALLS) { const b = el('button', '', CALLS[k][0]); b.type = 'button'; b.dataset.call = k; b.setAttribute('aria-pressed', call === k); b.onclick = () => { call = k; card(placeCard(...shown)); }; g.append(b); } return g; }
/* Every fact from a public list says which list and how old. */
const from = m => m.pin ? `${m.src}. ${m.checked ? 'Checked.' : 'Not checked yet.'}` : m.src ? `${m.src}. Not checked by an officer.` : m.co ? `From ${companyOf(m.co)}` : '';
/* Pins another fire company put on the shared map say whose they are. */
const companyOf = n => { const s = (book.D.stations || []).find(q => q.no === n); return s ? `${s.name.split(',')[0]} (${n})` : typeof n === 'string' ? n : `Station ${n}`; };
const item = (m, r, cls) => fact(r ? `${m.kind}, ${off(r)}` : m.kind === 'Building/House Number' ? 'Name or note' : m.kind, words(m) + (r ? '' : m.away || ''), from(m), cls);
const onlyIar = list => list.some(m => !m.src) ? iar() : null;
const gps = (x, y) => { const la = book.D.from[1] + y / 1e5, lo = -(book.D.from[0] + x / 1e5), dm = v => GPS.dm(v); return `${la.toFixed(5)}, -${lo.toFixed(5)}\nHelicopter: N${dm(la)} W${dm(lo)}`; };
const between = c => { if (!c || !c.corners.length) return ''; const s = k => `${k.name} (${off(k)})`; return c.corners.length > 1 ? `Between ${s(c.corners[0])} and ${s(c.corners[1])}` : `Near ${s(c.corners[0])}`; };
function placeCard(a, thing) {
  shown = [a, thing]; const me = thing && thing.me ? thing : null; if (me) thing = null;
  const all = a.here.filter(m => !m.same); if (thing && thing.kind && !all.includes(thing)) all.unshift(thing);
  /* Say so when a pin sits well away from the address it is filed under. */
  a.here.forEach(m => { const d = book.meters(a.x, a.y, m.x, m.y); m.lost = d > 300; m.away = d > 90 ? ` [pin is ${(Math.round(d * PLANS.FEET / 50) * 50).toLocaleString()} ft ${book.compass(a.x, a.y, m.x, m.y)} of the address]` : ''; });
  const beside = a.beside.filter(r => !all.includes(r.item) && !(wires && kindOf(r.item)[0] === 'rails')), is = p => all.filter(m => kindOf(m)[4] === p), part_ = {}, f = a.facts, D = book.D;
  const cross = book.cross(a.x, a.y, a.j >= 0 ? D.streets[D.places.s[a.j]] : '', a.j >= 0 ? 400 : 150);
  const sign = thing && thing.what !== undefined ? thing : null; if (sign) thing = null; const path = thing && thing.path; if (path) thing = null;
  const title = me ? me.title || 'My Location' : sign ? sign.t : path ? path.t : a.title || (thing ? thing.kind ? words(thing).split('. ')[0] || thing.kind : 'Hydrant ' + thing.t : 'This spot');
  const top = head(title, [a.landmark || (a.signs.length === 1 ? a.signs[0][1] : ''), sign && sign.addr, path && path.park, a.town || (me && me.town) || (thing && (thing.a || thing.addr) || '').split(',').slice(0, 2).join(','), a.units ? `${a.units} units` : ''].filter(Boolean).join(' · '));

  if (me || cross) { const s = el('section', 'part'); if (me) { const mh = !me.coord && mileHere(a, me); if (!me.coord) s.append(...howGood(me)); if (mh) s.append(mh); s.append(fact(cross ? `On or near ${cross.road}` : 'No named road close by', between(cross), '', 'blue'), fact(me.coord && !me.hw ? 'The same spot, other ways' : !me.coord && (me.rough || me.far > GPS.ROUGH) ? 'Rough coordinates, not exact' : 'Give this to dispatch or a helicopter', gps(a.x, a.y))); if (me.close >= 0) { const g = el('div', 'rows'), b = el('button', '', `Closest address: ${book.address(me.close)}, ${me.closeBy}. Tap to open it`); b.id = 'closest'; b.onclick = () => openPlace(me.close, 1.4); g.append(b); s.append(g); } } else if (between(cross)) s.append(el('p', 'cross', between(cross))); if (s.children.length) part_.cross = s; }
  const steep = (book.built(a.j) || {}).c;
  const warn = [...(steep ? [[`Steep driveway: ${steep[0] > 0 ? 'climbs' : 'drops'} ${Math.abs(steep[0])} ft in ${steep[1].toLocaleString()} ft`, `About ${Math.round(Math.abs(steep[0]) / steep[1] * 100)}% on average, and part of it is steeper. The model fire code limit for a fire lane is 10%. Federal laser survey, 2017 to 2018.`]] : []), ...a.plans.flatMap(p => p.alert.map(t => [`${p.name} (${p.date})`, t])), ...bundle(is('warn')).map(([k, t]) => [k, t.join('\n')])];
  if (a.power && !(wires && wires.power)) warn.push(['High-voltage line', `About ${off(a.power)}. ${a.power.h.volts ? a.power.h.volts + ',000 volts. ' : ''}National map, not exact.`]);
  if (a.station && !is('warn').includes(a.station.h)) warn.push([`Electric substation, ${off(a.station)}`, `${words(a.station.h)}. ${from(a.station.h)}`]);
  book.open.mines(a.x, a.y).filter(r => !all.includes(r.h)).forEach(r => warn.push([`Old mine, ${off(r)}`, `${words(r.h)}. ${from(r.h)}`]));
  if (a.flood) warn.push(/floodway/i.test(a.flood) ? ['Floodway', `FEMA zone ${a.flood}. This is where the deep, fast water goes in a flood${book.open.flood}`] : ['Flood zone', `FEMA zone ${a.flood}. High risk of flooding. It can be fast water here too${book.open.flood}`]);
  /* SizeUp says it for every address, not only the ones inside a flood zone. */
  if (self.SIZEUP && !a.flood && book.flood.length) { const r = book.flood.map(f => book.edge(f, a.x, a.y)).sort((p, q) => p.m - q.m)[0]; part_.flood = part('Flood Zone', fact('Not in a flood zone', r.m < 1610 ? `Closest one: ${r.feet.toLocaleString()} ft ${r.way}. Streets can flood outside it.` : 'None within a mile. Streets can still flood.', book.open.flood.replace(/^\. /, ''), 'green')); }
  if (warn.length) { const s = el('section', 'part'); warn.forEach(([k, t]) => { const w = el('div', 'warn'); w.append(el('b', '', k)); if (t) w.append(t); s.append(w); }); part_.warn = s; }
  /* Whose land it is, and drinking water */
  const own = book.open.land(a.x, a.y); if (own) part_.land = part('Whose Land', fact(own.name || own.who, [own.name ? own.who : '', `${own.acres.toLocaleString()} acres on this map`].filter(Boolean).join('. '), `NJ DEP open space map, copied ${own.date}`, 'green'));
  if (['gas', 'crash'].includes(call) && book.open.well(a.x, a.y)) part_.well = part('Drinking Water', fact('Public well area', 'A spill here can reach a public well. Keep it out of the ground and the drains.', 'NJ DEP well map', 'orange'));
  /* Bridges a rig cannot cross or fit under, within a mile. The fullest entry wins when two lists have the same bridge. */
  const stops = []; for (const r of [...book.nearest(book.stops, a.x, a.y, 9, 1610)].sort((p, q) => !!q.h.open - !!p.h.open || p.m - q.m)) if (!all.includes(r.h) && !stops.some(s => book.meters(s.h.x, s.h.y, r.h.x, r.h.y) < 90)) stops.push(r);
  if (stops.length) part_.avoid = part('Bridges to Avoid', stops.sort((p, q) => p.m - q.m).slice(0, 3).map(r => fact(`${r.h.t || r.h.n || r.h.kind}, ${off(r)}`, r.h.t ? r.h.n : '', from(r.h) || 'Company map', 'red')));
  if (book.open.calls.length) { const b = el('button', 'hosego', 'Who to Call'); b.id = 'callhere'; b.onclick = whoToCall; part_.calls = b; }
  const pool = thing && thing.kind && kindOf(thing)[2] === 'tower' ? thing : null; if (pool) part_.this = part(good(pool) ? 'Published Fill Site' : NOTPUB, item(pool, null, good(pool) && pool.sure ? 'blue' : 'orange'), good(pool) ? listed(pool) : el('p', 'src', ALTNOTE), pool.src ? null : iar());
  if (thing && !thing.kind) part_.this = part('This hydrant', thing.bad ? null : hydrant(thing), badPart(thing, () => { const was = [book.about(-1, thing.x, thing.y), thing]; keep(...was); card(placeCard(...was)); }), thing.bad ? hydrant(thing) : null, thing.pin ? null : iar());
  const snaps = [...new Set([...(thing ? [thing] : []), ...all, ...hs1(a, thing)])].filter(m => m.pin && m.photo); if (snaps.length) { const g = el('div', 'snaps'); snaps.forEach(m => snap(m, g)); part_.snaps = g; }
  if (thing && thing.pin || all.some(m => m.pin)) { const mine = (thing && thing.pin ? [thing] : all.filter(m => m.pin)).filter(m => m.own === tablet); if (mine.length) part_.mine = part('Added with this tablet', mine.map(m => { const b = el('button', 'back', `Take off the map: ${m.kind || 'Hydrant'}`); b.dataset.pin = m.pin; let sure = 0; b.onclick = async () => { if (!sure++) { b.textContent = 'Tap again to take it off'; return; } await ATLAS.pins.drop({ id: m.pin }); await pins(); closeCard(); map.pin(null); say('Taken off. Other tablets follow on Wi-Fi.'); }; return b; })); }
  /* Box Cards: the fire card for a fire, the rescue card for a crash. */
  const side = call === 'crash' ? /fire/i : ['fire', 'alarm'].includes(call) ? /rescue/i : null;
  const papers = docButtons([...a.plans.flatMap(p => p.d.map(([l, n]) => [`${p.name}: ${l}`, n])), ...all.flatMap(m => m.d.map(([l, n]) => [l, n])), ...a.zones.flatMap(z => z.d.filter(([l]) => !side || !side.test(l)).map(([l, n]) => [l.includes(z.n.replace(/\D/g, '')) ? l : `${z.n} ${l}`, n]))]); if (papers) part_.papers = part('Plans & Box Cards', papers);
  const way = is('in'); if (way.length) part_.in = part('Getting In', way.map(m => item(m)), onlyIar(way));
  /* Every opening from a public road, when this property is on the list */
  const into = book.ways2.into(a.x, a.y); if (into) part_.ways = part('Ways In', into.roads.map(([r, n]) => fact(r, n > 1 ? `${n} openings` : '', '', 'green')), into.around ? fact('A drive goes all the way around', '', '', 'green') : null, into.gate ? fact('Gate on a drive here', '', '', 'orange') : null, el('p', 'src', `OpenStreetMap, ${book.ways2.date}. Not checked by an officer.`));
  /* Water */
  const soft = is('water').filter(m => m !== pool && m.kind === 'Alternative fill site'), wet = is('water').filter(m => m !== pool && !soft.includes(m)), hs = a.hydrants.filter(r => r.h !== thing), feed = () => wet.map(m => item(m, null, good(m) ? m.sure ? 'blue' : 'orange' : 'red')), plugs = [...feed(), ...hs.map(r => hydrant(r.h, r)), ...a.dead.filter(r => r.h !== thing).map(r => hydrant(r.h, r))];
  const note = hs.some(r => r.road) ? 'Hydrant distances follow the edge of the road. Tap ' + (self.SIZEUP ? 'Hose Lay' : 'Hose') + ' for the lengths to pull.' : 'Distances are straight lines, not hose lays.';
  if (D.hydrants.length) { if (plugs.length) part_.water = part('Water', plugs, el('p', 'src', note), iar()); if (hs.length || wet.length) part_.hydrant = part('Closest Hydrant', feed(), hs.slice(0, 1).map(r => hydrant(r.h, r)), el('p', 'src', note), iar()); }
  const open = []; if (a.pond && !(pool && pool.kind === 'Pond or lake') && (call === 'brush' || !hs.length || hs[0].feet > 1000)) open.push(fact(`${a.pond.h.t || 'Pond or lake'}, ${off(a.pond)}`, `${a.pond.h.acres >= 10 ? Math.round(a.pond.h.acres).toLocaleString() : a.pond.h.acres.toFixed(1)} acres`, 'State water map, 2020. Nobody has checked depth or whether an engine can reach it.', 'orange')); if (call === 'brush' || !hs.length || hs[0].feet > 1000) a.draft.filter(r => r.h !== pool).forEach(r => open.push(item(r.h, r, 'orange'))); soft.forEach(m => open.unshift(item(m, null, 'orange'))); if (open.length) part_.open = part(NOTPUB, open, el('p', 'src', ALTNOTE));
  /* The company's own older preplans */
  if (a.plans.length) { const s = el('div', 'part'); for (const p of a.plans) { const dl = el('dl', 'facts'); p.f.forEach(([k, v]) => dl.append(el('dt', '', k), el('dd', '', v))); s.append(part(p.name, el('p', 'src old', `Company preplan, ${p.date}. OUT OF DATE: walk it again.`), dl)); } part_.plan = s; }
  const life = [...is('life').map(m => item(m)), ...(['gas', 'all'].includes(call) && !self.SIZEUP /* one building there, not the neighborhood */ ? a.people.map(r => item(r.h, r)) : [])]; if (life.length) part_.life = part('People who may need help', life);
  const tank = [...is('tank').map(m => item(m, null, 'orange')), ...a.tanks.map(r => item(r.h, r, 'orange'))]; if (tank.length) part_.tanks = part('Fuel, chemicals and charging', tank);
  const B = book.built(a.j); if (B && (B.d || B.g === 'U' || B.E)) part_.drop = lowPart(a, B);
  if (f && (f.stories || f.use || f.year || f.code) || a.area) { const dl = el('dl', 'facts'), row = (k, v) => v && dl.append(el('dt', '', k), el('dd', '', v)), g = f || {}; row('Use', [g.use, g.exact && g.exact[0] + g.exact.slice(1).toLowerCase()].filter(Boolean).join(': ')); row('Stories', g.stories); row('Walls', g.wall); if (B) { row('Type', { R: 'Row house or townhouse, shared walls', M: '2 to 4 families', H: 'Built as a house, used as a business' }[B.t]); row('Garage', { U: 'In the basement level', B: 'Built into the house', A: 'Attached' }[B.g]); row('Roof', [B.S && 'Slate', B.N && 'Mansard'].filter(Boolean).join(', ') + (B.S || B.N ? ` when surveyed in ${B.S || B.N}` : '')); row('Heat in this area', B.h && (B.h[0] === 'g' ? `Mostly gas: ${B.h[1]}% of homes` : `Mostly oil or propane: ${B.h[1]}% of homes. Look for a tank`)); } row('Built', g.year || ''); if (!g.wall) row('Tax code', g.code); row('Roof outline', a.area ? `About ${(Math.round(a.area / 50) * 50).toLocaleString()} sq ft` : '');
    part_.building = part('Building', dl, el('p', 'src', `STARTER: ${f ? `state tax record, ${nice(D.tax)}` : ''}${f && a.area ? '. ' : ''}${a.area ? 'Outline from FEMA aerial mapping, closest building to the address' : ''}. No officer has checked it.${B && B.h ? ' Heat is a Census survey of the whole area, 2020 to 2024, not this house.' : ''}`)); }
  const names = a.signs.length || sign ? [...a.signs.map(r => fact(r[1], [r[2], r[4] && `Unit ${r[4]}`, r[3]].filter(Boolean).join(', '))), sign && fact(sign.t, [sign.what, sign.phone].filter(Boolean).join(', '))].filter(Boolean) : []; if (names.length) { const p = part(sign ? 'Listed here' : names.length > 1 ? `Listed at this address: ${names.length}` : 'Listed at this address', names.slice(0, 8)); if (names.length > 8) { const b = el('button', 'back', `Show all ${names.length}`); b.onclick = () => b.replaceWith(...names.slice(8)); p.append(b); } p.append(el('p', 'src', `Public business list (Overture Maps), December 2026. Some may have moved or closed.${sign ? ' The exact address could not be matched, so the pin may be off.' : ''}`)); part_.signs = p; }
  const road = [...a.marks.map(r => item(r.h, r)), ...(wires ? [] : a.tracks).map(r => item(r.h, r)), ...a.limits.filter(r => !all.includes(r.h) && !stops.some(s => s === r || book.meters(s.h.x, s.h.y, r.h.x, r.h.y) < 90)).map(r => item(r.h, r, 'orange'))]; if (road.length) part_.road = part('Roads, bridges and tracks', road, onlyIar([...a.marks, ...(wires ? [] : a.tracks), ...a.limits].map(r => r.h))); part_.pipe = gasPart(a); part_.power = powerPart(a); part_.rail = railPart(a);
  const other = is('other').filter(m => !['Mile/Road', 'Highway exit', 'Railroad crossing ID', 'Railroad Crossing'].includes(m.kind)); if (other.length) part_.other = part('Also on the map here', other.map(m => item(m)), onlyIar(other));
  const way2 = [...a.trails.map(e => fact(`${e.h.t}${e.feet > 30 ? ', ' + off(e) : ', right here'}`, [e.h.color && (e.h.color === 'Unmarked' ? 'No trail markers' : `${e.h.color} trail markers`), e.h.ground && `${e.h.ground} surface`, e.h.park].filter(Boolean).join(', '), '', 'green')), ...a.parks.filter(r => !all.includes(r.h)).map(r => fact(`${r.h.t}, ${off(r)}`, r.h.n)), ...is('trail').map(m => fact(m.t, m.n))]; if (way2.length) part_.trail = part('Trails and park access', way2, el('p', 'src', 'NJ DEP parks map. Not checked by an officer.'));
  if (beside.length) { const g = el('div', 'rows'); beside.slice(0, 6).forEach(r => { const b = el('button', '', `${r.item.kind}, ${off(r)}. ${words(r.item)}`); b.onclick = () => tap(r.item.x, r.item.y, [r.item], 1); g.append(b); }); part_.near = part('Within 200 feet', g); }
  if (path) { part_.first = part_.trail; delete part_.trail; }
  const other1 = !me && shown[1]; if (self.SIZEUP && !other1) return SIZEUP.card({ a, me, top, title, part_ });
  return [top, self.SIZEUP && SIZEUP.back(), boxLine(a, me, thing), me ? null : prePart(a, thing), me && me.hw ? mileParts(me.hw) : null, part_.this, part_.cross, part_.first, part_.snaps, ...(self.SIZEUP ? [] : [chooser(), walkPart(a), me && (me.hw ? me.hw.h.x : (m => m && m.h.x && m.m < 12)(book.mileAt(a.x, a.y))) || pool && pool.kind === 'Pond or lake' ? null : hoseButton(a, title), helpers(a.x, a.y, title, a, me && me.hw ? me.town : null)]), ...CALLS[call][1].split(' ').map(k => part_[k]), part_.mine].filter(Boolean);
}
/* A lower floor that may be open on one side: what the ground does around the building, and which side is low. Side A faces the road. */
function lowPart(a, B) {
  const way = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'], out = []; let side = '';
  if (B.d) { const f = setup(a.j), t = f && !f.lost && f.tower; if (t) { const front = Math.atan2((t.x - a.x) * book.squeeze, t.y - a.y) * 180 / Math.PI, turn = ((B.d[1] - front) % 360 + 360) % 360; side = `Side ${'ABCD'[Math.round(turn / 90) % 4]}, `; }
    out.push(fact(`Ground drops ${B.d[0]} ft toward ${side}${way[Math.round(B.d[1] / 45) % 8]}`, B.g === 'U' ? 'The tax record says the garage is in the basement level.' : B.E ? `A ${B.E} survey says a lower floor is open to the outside.` : 'There may be a lower floor open on that side. Look for it on the 360.', 'Measured by the 2017 to 2018 laser survey. Nobody has looked for a door.', 'orange')); }
  else out.push(fact('Lower floor open to the outside', B.g === 'U' ? 'The tax record says the garage is in the basement level.' : `A ${B.E} survey says so.`, '', 'orange'));
  return part('Low Side', out);
}
/* One tap to the preplan on file for this building. Nothing shows when there is none. */
function prePart(a, thing) { const f = ATLASMAP.fileAt(a.j, thing); if (!f) return null; const b = el('a', 'prego', 'Open Preplan'), n = f.docs.reduce((k, m) => k + m.d.length, 0), days = [...new Set(f.plans.map(p => p.date))]; b.id = 'openpre'; b.href = 'preplans.html#' + f.id; b.append(el('small', '', [f.title, ...days, n ? `${n} document${n > 1 ? 's' : ''}` : ''].filter(Boolean).join('. '))); return b; }
/* Pinned hydrants close to this spot can have a photo too. */
const hs1 = (a, thing) => (a.close || a.hydrants).filter(r => r.h.pin && r.h !== thing && r.feet < 500).map(r => r.h);
async function snap(m, g) {
  const b = await ATLAS.plans.file('pin-' + m.pin); if (!b) return; const url = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })), k = el('button', 'snap'), i = el('img'), name = [CALLED[m.kind] || m.kind || 'Hydrant', m.n || m.notes].filter(Boolean).join('. ');
  i.alt = name; i.onload = () => URL.revokeObjectURL(url); i.src = url; k.dataset.photo = m.pin; k.append(i, el('span', '', name)); k.onclick = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = [URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))]; doc = { at: 0, label: name }; $('viewer').hidden = false; $('vname').textContent = name; page(0); }; g.append(k);
}
/* ---- who to call, and how old everything is ---- */
function whoToCall() {
  const by = new Map(); book.open.calls.forEach(r => by.has(r[0]) ? by.get(r[0]).push(r) : by.set(r[0], [r]));
  card([head('Who to Call', 'Dispatch first'), ...[...by].map(([k, l]) => part(k, l.map(r => fact(r[2], r[1], `From ${r[3]}`)))), el('p', 'src', `${book.open.callsNote} Numbers were read off a company or government page in ${book.open.callsDate}.`)]);
}
function dataDates() {
  const rest = new Map(); book.D.items.forEach(m => { if (m.src && !m.open && !m.pin) { const k = rest.get(m.kind) || new Map(); k.set(m.src, (k.get(m.src) || 0) + 1); rest.set(m.kind, k); } });
  card([head('Data Dates', 'Where it came from, and how old it is'), part('This map', fact(ATLASMAP.version(), 'The same letters on two screens or tablets mean the same map.')), part('Company map', fact('IamResponding', `Copied ${nice(book.D.iar)}`)), book.open.layers.length ? part('Public data', book.open.layers.map(l => fact(l.name, `${l.said}${l.aged ? '. OVER 2 YEARS OLD' : ''}`, [l.by, l.note].filter(Boolean).join('. '), l.aged ? 'orange' : 'green'))) : null, rest.size ? part('Also on the map', [...rest].map(([k, s]) => fact(k, [...s].sort((a, b) => b[1] - a[1])[0][0]))) : null].filter(Boolean));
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
  const g = el('div', 'rows'), all = el('button', 'back', 'Show them all on the map'); all.id = 'allhouses'; all.onclick = () => { closeCard(); LAYER.add('stations'); const l = book.stations, X = l.map(m => m.x), Y1 = l.map(m => m.y), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y1), y1 = Math.max(...Y1), s = map.state(); map.pin(null); map.go((x0 + x1) / 2, (y0 + y1) / 2, Math.min(s.w / ((x1 - x0) * book.squeeze), (s.h - 90) / (y1 - y0)) / PLANS.YARD * .9); };
  book.stations.forEach(m => { const b = el('button', 'house'); b.append(el('b', '', m.st), el('span', '', m.t)); b.lastChild.append(el('small', '', `${m.a}. ${from46(m.x, m.y)}`)); b.dataset.house = m.st; b.onclick = () => openStation(m, 1.4); g.append(b); });
  card([head('Fire Houses', 'Hunterdon County and close neighbors'), all, g]);
}

/* ---- buttons ---- */
function layers() {
  boxWatch(); $('floodkey').hidden = !on.has('lines'); for (const [id, k] of [['floodbtn', 'lines'], ['boxbtn', 'boxes']]) { $(id).setAttribute('aria-pressed', on.has(k)); $(id).onclick = () => LAYER.flip(k); } /* one tap each, in Recon and SizeUp */ if (self.SIZEUP) return; /* it picks its own layers */ $('dots').hidden = !on.has('hydrants');
  /* A switch with nothing behind it is clutter, so Roads That Flood comes up with the first one somebody adds. */
  const any = id => id !== 'wet' || !!book && book.D.items.some(m => m.kind === 'Road that floods'), rows = LAYER.more.map(([n, l]) => [n, l.filter(any)]);
  const none = el('button', '', on.size ? 'All Off' : 'All On'), open = !$('layerbox').hidden, more = el('button', '', open ? 'Less' : 'More'), rest = rows.flatMap(q => q[1]).filter(id => on.has(id)).length; none.id = 'alloff'; none.onclick = () => LAYER.set(on.size ? [] : LAYER.list);
  more.id = 'layers'; more.setAttribute('aria-expanded', open); if (!open && rest) more.append(el('small', '', `${rest} on`)); more.onclick = () => { $('layerbox').hidden = open; layers(); };
  $('quick').replaceChildren(...LAYER.quick.map(id => LAYER.button(id, true)), none, more); $('layerbox').replaceChildren(...rows.flatMap(([n, l]) => { const g = el('div', 'grid'); g.append(...l.map(id => LAYER.button(id, true))); return [el('h3', '', n), g]; }));
}
/* ---- tools: measure, and the danger zone ---- */
const feetOf = (x1, y1, x2, y2) => book.meters(x1, y1, x2, y2) * PLANS.FEET, big = f => f < 2640 ? `${Math.round(f).toLocaleString()} ft` : `${(f / 5280).toFixed(f < 10560 ? 2 : 1)} miles`;
function helpers(x, y, name, a1, road) { const g = el('div', 'docs tools2'), a = el('button', '', 'Measure From Here'), b = el('button', '', 'Danger Zone Here'); a.id = 'measurehere'; b.id = 'dangerhere'; a.onclick = () => { closeCard(); measure([{ x, y }]); map.go(x, y, Math.max(.9, map.state().m)); }; b.onclick = () => danger(x, y, name); g.append(a, b, ...near.buttons()); if (road != null && $('backnotes').hidden) g.append(notesButton(null, [name, road].filter(Boolean).join(', '))); if (a1 && a1.j >= 0) g.append(walkButton(a1), ...($('backnotes').hidden ? [notesButton(a1)] : [])); return g; }
/* Field Notes, with the address already filled in. */
function notesButton(a, text) { const b = el('button', '', 'Start Field Notes'); b.id = 'noteshere'; b.onclick = () => { location.href = 'reports.html#' + new URLSearchParams({ address: text || `${book.address(a.j)}, ${book.townOf(a.j)}` }); }; return b; }
let line = [];
function measure(first) { off2(); line = first || []; map.pin(null); $('ruler').hidden = false; document.body.classList.add('adding'); rule(); }
function mark(x, y) { line.push({ x, y }); rule(); }
function rule() {
  let f = 0; for (let k = 1; k < line.length; k++) f += feetOf(line[k - 1].x, line[k - 1].y, line[k].x, line[k].y);
  $('rulerline').textContent = line.length < 2 ? line.length ? 'Now tap where it ends.' : 'Tap where it starts.' : `${Math.round(f).toLocaleString()} ft: ${Math.ceil(Math.round(f) / 100)} length${f > 100 ? 's' : ''} of 5-inch`;
  $('rulerhelp').textContent = line.length < 2 ? 'Tap a hydrant to start right on it.' : 'Tap each turn to follow the road. Measured flat on the map, 100 ft lengths. Add some for slack.'; $('ruleundo').disabled = $('ruleclear').disabled = !line.length; $('rulerline').dataset.feet = Math.round(f); map.over({ path: line });
}
function off2() { sheet(''); $('ruler').hidden = true; line = []; if (map) map.over({ path: [] }); adding(false); }
for (const k in SHEETS) $(SHEETS[k]).onclick = () => sheet($(k).hidden ? k : '');
$('measure').onclick = () => measure(); $('ruleundo').onclick = () => { line.pop(); rule(); }; $('ruleclear').onclick = () => { line = []; rule(); }; $('ruledone').onclick = off2;
$('who').onclick = () => { sheet(''); whoToCall(); }; $('dates').onclick = () => { sheet(''); dataDates(); };
$('walklist').onclick = () => { location.href = 'walk.html'; };
$('placard').onclick = () => { sheet(''); placard(null); };
$('danger').onclick = () => { sheet(''); aimAt((x, y) => { const j = book.closest(x, y, 60); danger(x, y, j >= 0 ? 'near ' + book.address(j) : 'this spot'); }); };
const RINGS = [['150 ft', 150], ['330 ft', 330], ['1,000 ft', 1000], ['1/2 mile', 2640], ['1 mile', 5280]]; let ring = null;
function danger(x, y, name, feet = 0, haz = null) {
  const area = haz && haz.down && haz.from != null ? plume(x, y, feet, haz.down, (haz.from + 180) % 360) : null;
  ring = { x, y, name, feet, haz }; map.over({ ring: feet ? { x, y, r: feet / PLANS.FEET, wide: haz && haz.down && !area ? haz.down * 1609.344 : 0, area: area && area.shape } : null }); $('ringbtn').hidden = !feet; $('ringbtn').textContent = `Danger Zone: ${big(feet)}`;
  const set = f => danger(x, y, name, f), chips = el('div', 'chips'), own = el('input'), go = el('button', 'back', 'Set'), row = el('div', 'ownfeet'); chips.id = 'rings';
  RINGS.forEach(([t, f]) => { const b = el('button', '', t); b.setAttribute('aria-pressed', f === feet); b.onclick = () => set(f); chips.append(b); });
  own.type = 'text'; own.inputMode = 'numeric'; own.id = 'ownfeet'; own.placeholder = 'Other distance in feet'; own.setAttribute('aria-label', 'Other distance in feet'); if (feet && !RINGS.some(r => r[1] === feet)) own.value = feet; go.id = 'setfeet'; go.onclick = () => { const f = parseInt(own.value.replace(/\D/g, ''), 10); f >= 10 && f <= 26400 ? set(f) : say('Type a distance from 10 to 26,400 feet.'); }; own.onkeydown = e => { if (e.key === 'Enter') go.click(); }; row.append(own, go);
  const out = [head('Danger Zone', name === 'My Location' ? 'Around this tablet' : name), part('How far?', chips, row, haz ? null : el('p', 'src', 'Look up the placard, or use the distance command gives you.'))];
  const plac = el('button', 'hosego', haz ? `Back to ${haz.what}` : 'Look Up a Placard'); plac.id = 'ringplacard'; plac.onclick = () => haz ? haz.back() : placard({ x, y, name }); out.splice(1, 0, plac);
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
  card(out); const s = map.state(), { w, h } = gap(), far1 = Math.max(feet, haz && haz.down ? haz.down * 5280 : 0), m = feet ? Math.min(w, h) * .92 / (2 * far1 / PLANS.FEET) : Math.max(.5, Math.min(1, s.m)); map.pin({ x, y }); middle(x, y, m);
}
function noRing() { ring = null; map.over({ ring: null }); $('ringbtn').hidden = true; map.pin(null); }
$('hosebtn').onclick = () => { if (lay) hoseCard(true); };
$('hosetool').onclick = () => { sheet(''); aimAt((x, y) => { const j = book.closest(x, y, 60); hose(j, x, y, j >= 0 ? `${book.address(j)}, ${book.townOf(j)}` : 'This spot'); }); };
$('ringbtn').onclick = () => danger(ring.x, ring.y, ring.name, ring.feet, ring.haz);

/* ---- wind, for the danger zone only. With no internet it is simply not there. Everything else live is on the Conditions screen. ---- */
const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), away = (text, url) => { const a = el('a', 'back away', text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
const windFact = w => fact(w.speed ? `From the ${w.from || 'changing directions'}, ${w.speed} mph${w.gust ? `, gusts ${w.gust}` : ''}` : 'Calm', '', `${w.place}, ${clock(w.at)}. It can be different where you are.`, 'blue');
$('houses').onclick = stationList;

/* ---- add to the map: put the cross on it, say what it is, save. Works with no signal. ---- */
const NOTPUB = 'Alternative Fill Site, NOT PUBLISHED', ALTNOTE = 'Nobody in the company has said this can be used. Look at it before a tender is sent.', good = m => m.kind === 'Published fill site', LISTED = 'On the company list with a fill site number. Nobody has confirmed that it works today. Have it checked before you count on it. The officer decides.', listed = m => el('p', m.sure ? 'src' : 'src warnalt', m.sure ? 'On the company list with a fill site number. The officer decides.' : LISTED);
const ADD = ['Hydrant', 'Fill site', 'Helicopter Landing Zone', 'Knox Box', 'FDC', 'Fire Alarm Control Panel', 'Gas Shutoff Valve', 'Floor and Roof Truss Construction', 'Solar Panel', 'Hazard', 'Road that floods', 'Locked Access Point', 'Something else'], CALLED = { 'Fill site': 'Alternative fill site', 'Helicopter Landing Zone': 'Landing zone', 'Fire Alarm Control Panel': 'Alarm panel', 'Gas Shutoff Valve': 'Gas shutoff', 'Floor and Roof Truss Construction': 'Truss roof or floor', 'Solar Panel': 'Solar panels', 'Locked Access Point': 'Locked gate or door' };
const CAPS = [['Blue', '1500+ GPM by cap color'], ['Green', '1000-1499 GPM by cap color'], ['Orange', '500-999 GPM by cap color'], ['Red', '< 500 GPM by cap color'], ['No color', '']];
let tablet = '', gpsFix = null;
function adding(yes) { $('adder').hidden = $('cross').hidden = !yes; document.body.classList.toggle('adding', yes); }
let aimed = null, unaimed = null;
$('add').onclick = () => { sheet(''); aimAt(addForm); };
/* The cross: move the map under it, then say it is here. */
function aimAt(then, back) { aimed = then; unaimed = back || null; closeCard(); sheet(''); $('found').hidden = true; gpsFix = null; map.pin(null); const s = map.state(); if (s.m < 1.2) map.zoom(1.2 / s.m); adding(true); }
$('addno').onclick = () => { adding(false); if (unaimed) unaimed(); };
$('addme').onclick = () => find(p => { const x = (p.coords.longitude - book.D.from[0]) * 1e5, y = (p.coords.latitude - book.D.from[1]) * 1e5; if (!book.reach(x, y)) return say('This tablet is outside the area on this map.'); if ($('adder').hidden) return; gpsFix = { x, y, far: p.coords.accuracy }; map.me(gpsFix); map.go(x, y, 2.2); say(`${p.rough ? 'ROUGH: only good' : 'Good'} to about ${GPS.far(p.coords.accuracy)}. Move the map if the cross is off.`); });
$('addhere').onclick = () => { unaimed = null; const s = map.state(); adding(false); aimed(s.cx, s.cy); };
function addForm(x, y) {
  let kind = '', cap = '', photo = null; const P = book.D.places, j = book.closest(x, y, 90), where = j >= 0 ? `${book.address(j)}, ${book.townOf(j)}` : '', moved = gpsFix ? book.meters(x, y, gpsFix.x, gpsFix.y) : 1e9, close = book.nearest(book.D.hydrants, x, y, 1, 25)[0];
  const row = book.cross(x, y, '', 150), near = row && row.corners.length ? `On or near ${row.road}, ${row.corners[0].feet} ft from ${row.corners[0].name}` : row ? `On or near ${row.road}` : '';
  const what = el('div', 'chips'), caps = el('div', 'chips'), note = el('textarea'), who = el('input'), save = el('button', 'pick', 'Save to the map'), dup = fact('There is already a hydrant here', close ? `${close.h.t || 'No number'}, ${off(close)}` : '', '', 'orange'); what.id = 'addkind'; caps.id = 'addcap'; note.id = 'addnote'; note.rows = 2; note.maxLength = 300; who.id = 'addwho'; who.maxLength = 60; who.autocomplete = 'off'; who.value = memory.get('atlas46-by'); save.id = 'addsave'; save.disabled = true; note.setAttribute('aria-label', 'Note'); who.setAttribute('aria-label', 'Your name'); note.placeholder = 'Side, code, color, anything that helps';
  const capPart = part('Cap Color', caps); capPart.hidden = true; dup.hidden = true;
  const press = (g, b) => [...g.children].forEach(x => x.setAttribute('aria-pressed', x === b));
  ADD.forEach(k => { const b = el('button', '', CALLED[k] || k); b.dataset.kind = k; b.setAttribute('aria-pressed', false); b.onclick = () => { kind = k; press(what, b); capPart.hidden = k !== 'Hydrant'; dup.hidden = k !== 'Hydrant' || !close; save.disabled = false; }; what.append(b); });
  CAPS.forEach(([n, f]) => { const b = el('button', '', n); b.setAttribute('aria-pressed', false); b.onclick = () => { cap = f; press(caps, b); }; caps.append(b); });
  const got = el('p', 'src', ''), shown1 = el('img', 'taken'), shot = (label, camera) => { const l = el('label', 'back shot', label), i = el('input'); i.type = 'file'; i.accept = 'image/*'; if (camera) i.capture = 'environment'; i.onchange = () => { if (i.files[0]) { photo = i.files[0]; got.textContent = 'Photo added.'; const u = URL.createObjectURL(photo); shown1.onload = shown1.onerror = () => URL.revokeObjectURL(u); shown1.src = u; shown1.hidden = false; } }; l.append(i); return l; }, shots = el('div', 'shots'); shots.append(shot('Take a photo', true), shot('Upload a photo', false)); shown1.hidden = true; shown1.alt = 'Your photo';
  save.onclick = async () => { save.disabled = true; memory.set('atlas46-by', who.value.trim()); try {
    const p = await ATLAS.pins.add({ kind: kind === 'Road that floods' ? 'Hazard' : kind, flow: kind === 'Hydrant' ? cap : kind === 'Road that floods' ? 'ROAD FLOODS' : '', note: note.value.trim(), by: who.value.trim(), address: where, near, lat: +(book.D.from[1] + y / 1e5).toFixed(6), lng: +(book.D.from[0] + x / 1e5).toFixed(6), how: moved < 15 ? `Tablet GPS, good to ${Math.round(gpsFix.far * PLANS.FEET)} ft` : 'Placed by hand on the map' }, photo);
    await pins(); const m = book.pinned().find(q => q.pin === p.id), group = kindOf(m.kind ? m : { kind: 'x' })[0]; LAYER.add(m.kind ? group : 'hydrants'); m.p >= 0 ? openPlace(m.p) : openSpot(m.x, m.y, m); say('Saved. Every tablet gets it on Wi-Fi.');
  } catch (err) { save.disabled = false; say(/quota|full/i.test(err.name + err.message) ? 'NOT saved. This tablet is out of space. Clear some space, then tap Save again.' : 'NOT saved. Tap Save again.'); console.error(err); } };
  card([head('Add to Map', [where || 'No address close by', near].filter(Boolean).join(' · ')), part('Photo', shots, shown1, got), part('What is it?', what), dup, capPart, part('Note', note), part('Your name', who), save]); map.pin({ x, y });
}
$('inbox').onclick = () => { if ($('inbox').dataset.box) card(boxCard($('inbox').dataset.box)); };
$('sun').onclick = () => map && ATLASMAP.sun.flip(); ATLASMAP.sun.watch(v => $('sun').setAttribute('aria-pressed', v));
ATLASMAP.views.watch(v => { if (self.SIZEUP) $('view').setAttribute('aria-pressed', v !== 'map'); $('viewlist').replaceChildren(...ATLASMAP.views.buttons(id => { sheet(''); if (id === 'topo' && !map.land()) say('Opening the hills...'); })); });
$('nearlz').onclick = () => { sheet(''); closest('L'); }; $('nearfill').onclick = () => { sheet(''); closest('F'); };
$('in').onclick = () => map.zoom(1.7); $('out').onclick = () => map.zoom(1 / 1.7);
/* My Location: one tap, and everything around this tablet comes up. The position is taken fresh each time. */
function here(p, late) {
  const D = book.D, x = (p.coords.longitude - D.from[0]) * 1e5, y = (p.coords.latitude - D.from[1]) * 1e5; if (!book.reach(x, y)) return say('This tablet is outside the area on this map.');
  if (late) { map.me({ x, y, far: p.coords.accuracy }); return say('Found this tablet. Tap My Location to go there.'); }
  openPoint(x, y, { far: p.coords.accuracy, rough: !!p.rough }); }
/* Any point: where it is in words, and everything around it. */
function openPoint(x, y, more) {
  const close = book.closest(x, y, 400), P = book.D.places, me = { me: true, close, town: close >= 0 ? book.townOf(close) : '', ...more }; if (close >= 0) me.closeBy = `${(Math.round(book.meters(x, y, P.x[close], P.y[close]) * PLANS.FEET / 10) * 10).toLocaleString()} ft ${book.compass(x, y, P.x[close], P.y[close])}`;
  $('note').hidden = true; $('found').hidden = true; if (!me.coord) map.me({ x, y, far: me.far }); const a = book.about(-1, x, y); keep(a); card(placeCard(a, me)); aim(x, y, 1.1); if (!me.coord) map.pin(null);
}
/* A position can take half a minute. If the officer has opened something else by then, only the blue dot moves. */
document.addEventListener('click', e => { if (e.target.id !== 'map') busy++; }, true);
$('where').onclick = () => { sheet(''); find(here); }; $('findstop').onclick = stopFind; $('gpscheck').onclick = gpsCheck;
$('q').addEventListener('input', look); $('q').addEventListener('focus', () => { if (book && $('q').value.trim().length > 1) look(); }); $('q').addEventListener('keydown', e => { if (e.key === 'Enter' && results.length && !$('found').hidden) first(); });
$('clear').onclick = () => { $('q').value = ''; look(); closeCard(); if (map) { map.pin(null); noWay(); } near.from = null; if (self.SIZEUP) { noHose(); SIZEUP.clear(); } $('q').focus(); };
let broken = false; $('fetch').onclick = async () => { $('fetch').hidden = true; if (broken && navigator.onLine) { await ATLASMAP.again().catch(() => {}); broken = false; } await ATLAS.plans.refresh(); load(); };
/* The tablet's own Back button closes what is on top first, the way every other app does, and only then leaves Recon. */
const tops = () => [['viewer', closeDoc], ['adder', () => adding(false)], ['ruler', off2], ...Object.keys(SHEETS).map(k => [k, () => sheet('')]), ['found', () => { $('found').hidden = true; $('q').blur(); }], ['card', () => { if (boxBack) { boxBack(); history.pushState({ recon: ++steps }, ''); return; } closeCard(); if (map) map.draw(); }]].filter(([id]) => !$(id).hidden);
let steps = 0; const watch = new MutationObserver(() => { while (steps < tops().length) { history.pushState({ recon: ++steps }, ''); } });
new ResizeObserver(dockSize).observe(self.SIZEUP ? $('sizebar') : $('dock')); for (const id of ['viewer', 'adder', 'ruler', ...Object.keys(SHEETS), 'found', 'card']) watch.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
addEventListener('popstate', () => { steps = Math.max(0, steps - 1); const t = tops()[0]; if (t) t[1](); else history.back(); });
ATLAS.status().then(s => { tablet = s.tablet || ''; });
LAYER.watch(layers); ATLAS.start(() => { load().catch(err => { broken = true; book = map = null; $('ask').hidden = $('viewer').hidden = true; $('empty').hidden = false; $('stage').hidden = true; $('why').textContent = 'Recon could not be opened on this tablet. Tap Try now on Wi-Fi.'; $('fetch').hidden = false; console.error(err); }); });
