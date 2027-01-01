/* Box Info: every fire box, one tap each. The box pages are the same ones Recon shows. */
'use strict';
const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const part = (title, ...kids) => { const s = el('section', 'part'); s.append(el('h3', '', title), ...kids.flat().filter(Boolean)); return s; };
const fact = (b, span, small, cls = '') => { const d = el('div', 'fact ' + cls); d.append(el('b', '', b)); if (span) d.append(el('span', '', span)); if (small) d.append(el('small', '', small)); return d; };
let book = null, noteTimer; const say = t => { $('note').textContent = t; $('note').hidden = false; clearTimeout(noteTimer); noteTimer = setTimeout(() => { $('note').hidden = true; }, 5000); };
const at = () => 'BOX ' + location.hash.slice(1), go = n => { location.hash = n.slice(4); };
/* One line for a box: number, where, who goes first, water, and the date on its card. */
function row(q) {
  const D = book.D, t = el('a', 'boxrow'), w = q.co && q.k === 'road' ? null : FIREBOX.water(q), d = el('div'), f = D.boxes && D.boxes.dates && D.boxes.dates[q.co ? (q.dt || {}).fire : 'fire']; t.href = '#' + q.n.slice(4); t.dataset.box = q.n;
  d.append(el('strong', '', q.i && q.of ? q.i.map(s => s.split(/[,:]/)[0]).join(', ') : q.s || q.t || (q.i || []).join(', '))); if (q.o) d.append(el('span', '', `First: ${q.o[0][0]}`)); if (w) d.append(el('small', w.c, w.t)); if (f) d.append(el('i', FIREBOX.old(f) ? 'old' : '', FIREBOX.dated(f, true))); t.append(el('b', '', q.n.slice(4)), d); return t;
}
const rows = l => { const g = el('div', 'boxrows'); g.append(...l.map(row)); return g; };
/* The search box takes a box number, a street, an address, or the name of a place. */
function look() {
  const t = $('q').value.trim(), D = book.D, all = FIREBOX.list(D); $('clear').hidden = !t; if (t.length < 2) return home();
  const n = PLANS.norm(t), num = /^(?:box\s*)?(\d{2,4})$/i.exec(t), out = [], hit = all.filter(b => num ? b.n.slice(4).startsWith(num[1]) : [b.s, b.t, ...(b.i || [])].some(s => s && PLANS.norm(s).includes(n)));
  const say1 = (b, title, small) => { const k = el('button', ''); k.append(el('b', '', title), el('span', '', b.name || b.n)); if (small || b.small) k.append(el('small', '', [small, b.small].filter(Boolean).join('. '))); k.onclick = () => go(b.b.n); return k; };
  const streets = [], spots = [], away1 = [], away2 = [], seen = new Set();
  if (!num) for (const r of book.search(t, 14)) {
    const P = D.places;
    if (r.street != null) { const s = FIREBOX.split(book, r.only || book.rows[r.street]), g = el('div', 'street'); g.append(el('b', '', D.streets[r.street]), el('small', '', r.towns.slice(0, 3).join(', '))); s.boxes.forEach(q => { const k = el('button', ''); k.dataset.go = q.n; k.append(el('span', '', q.n), el('small', '', `${q.lo < 1e9 ? q.lo === q.hi ? `Number ${q.lo}` : `Numbers ${q.lo} to ${q.hi}` : ''} (${q.c} address${q.c > 1 ? 'es' : ''})`)); k.onclick = () => go(q.n); g.append(k); }); if (s.gap) g.append(el('small', '', `${s.gap} of these ${s.gap > 1 ? 'are' : 'is'} just outside the drawn lines, so the closest box is used.`)); if (s.out) g.append(el('small', '', s.boxes.length ? `${s.out} address${s.out > 1 ? 'es' : ''} outside every box we have.` : 'Outside every box we have.')); if (s.boxes.length) streets.push(g); else away1.push(g); continue; }
    const j = r.place, spot = r.mile ? [r.mile.x, r.mile.y, (c => c >= 0 ? book.townOf(c) : '')(book.closest(r.mile.x, r.mile.y, 400))] : j >= 0 ? [P.x[j], P.y[j], book.townOf(j)] : r.sign ? [r.sign.x, r.sign.y, ''] : null; if (!spot) continue; const name = r.title || book.address(j), where = j >= 0 ? `${r.title && r.title !== book.address(j) ? book.address(j) + ', ' : ''}${spot[2]}` : r.sign ? r.sign.addr || '' : spot[2], id = name + where; if (seen.has(id)) continue; seen.add(id);
    const b = FIREBOX.at(book, ...spot); if (b) spots.push(say1(b, name, where)); else { const k = el('div', 'none'); k.append(el('b', '', name), el('span', '', 'Outside every box we have'), el('small', '', where)); away2.push(k); }
  }
  streets.push(...away1); streets.length = Math.min(streets.length, 5); spots.push(...away2); spots.length = Math.min(spots.length, 8); /* ours first */
  if (hit.length) out.push(part('Boxes', rows(hit))); if (streets.length) out.push(part('Streets', streets)); if (spots.length) { const g = el('div', 'finds'); g.append(...spots); out.push(part('Addresses and Places', g)); }
  if (streets.length || spots.length) out.push(...FIREBOX.stamp(D, 'streets', 'lines')); $('boxes').replaceChildren(...(out.length ? out : [el('p', '', 'Nothing found. Check the spelling, or leave off Road or Street.')]));
}
function home() { const D = book.D, all = FIREBOX.list(D), group = (k, name) => { const l = all.filter(q => typeof k === 'number' ? q.co === k : !q.co && q.k === k); return l.length ? part(name, rows(l)) : null; }; const m = el('a', 'pick mapgo', 'Township Box Map'); m.id = 'mapgo'; m.href = '#map'; $('boxes').replaceChildren(...[m, group('fire', 'Fire Boxes'), group('high', 'High-Hazard Boxes'), group('road', 'Interstate 78'), group(45, 'Clinton Fire Department (45)'), group(18, 'Lebanon Fire Company (18)'), FIREBOX.codes(D), FIREBOX.ages(D)].filter(Boolean)); }
let from = 0, viaMap = false; /* a box opened from the map goes back to the map */
function draw() {
  if (!book) return; if (location.hash === '#map') { viaMap = true; return BOXMAP.start(book); } BOXMAP.stop(); if (!location.hash.slice(1)) viaMap = false; if (typeof closeDoc === 'function' && doc) closeDoc(); const D = book.D, b = FIREBOX.get(D, at()), back = $('home'); back.lastChild.textContent = b ? viaMap ? 'Map' : $('q').value.trim().length > 1 ? 'Search' : 'Boxes' : 'Home'; back.href = b ? viaMap ? '#map' : '#' : './'; back.firstChild.style.display = b ? 'none' : ''; $('find').hidden = !!b;
  if (b) { $('title').textContent = b.n; const m = el('a', 'back away', 'Show on the Map'); m.id = 'onmap'; m.href = 'plans.html#box=' + encodeURIComponent(b.n); $('boxes').replaceChildren(el('p', 'kind', FIREBOX.kind(b)), ...FIREBOX.body(book, b, 'fire', go), m); scrollTo(0, 0); return; }
  $('title').textContent = 'Box Info'; look(); scrollTo(0, from);
}
addEventListener('scroll', () => { if (!location.hash.slice(1)) from = scrollY; }, { passive: true });
$('q').addEventListener('input', () => { from = 0; if (book) look(); }); $('clear').onclick = () => { $('q').value = ''; from = 0; look(); $('q').focus(); }; $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { $('q').blur(); const k = document.querySelectorAll('#boxes .boxrow,#boxes button[data-go],#boxes .finds button'); const r = book ? book.search($('q').value) : []; if (k.length === 1 && (!r.length || book.exact($('q').value, r[0], r))) k[0].click(); /* never open a guess */ } });
async function load() {
  if (book) { if (location.hash === '#map' && !self.boxMap) BOXMAP.start(book); /* the map came in while this screen was open */ if (await ATLASMAP.check() && at() !== 'BOX ' && location.hash !== '#map') draw(); return; } const b = await ATLASMAP.book({ quiet: () => BOXMAP.quiet() && !$('q').value && $('viewer').hidden && (!location.hash.slice(1) || location.hash === '#map') }); if (book) return;
  if (!b) { const s = await ATLAS.plans.status(); $('boxes').replaceChildren(el('p', '', s.linked ? 'The boxes are not on this tablet yet. They come from the company Drive the first time it is on Wi-Fi, and then work with no signal.' : 'This tablet is not linked to the company Drive yet, so there is nothing here.')); return; }
  book = b; draw(); self.boxBook = book;
}
addEventListener('hashchange', draw);
ATLAS.start(() => { load().catch(err => { console.error(err); $('boxes').replaceChildren(el('p', '', 'The boxes could not be opened. A fresh copy comes by itself on Wi-Fi.')); }); });
