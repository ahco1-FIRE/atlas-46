/* Box Directory: every fire box, one tap each. The box pages are the same ones Recon shows. */
'use strict';
const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const part = (title, ...kids) => { const s = el('section', 'part'); s.append(el('h3', '', title), ...kids.flat().filter(Boolean)); return s; };
const fact = (b, span, small, cls = '') => { const d = el('div', 'fact ' + cls); d.append(el('b', '', b)); if (span) d.append(el('span', '', span)); if (small) d.append(el('small', '', small)); return d; };
let book = null, noteTimer; const say = t => { $('note').textContent = t; $('note').hidden = false; clearTimeout(noteTimer); noteTimer = setTimeout(() => { $('note').hidden = true; }, 5000); };
const at = () => 'BOX ' + location.hash.slice(1);
function draw() {
  if (!book) return; if (typeof closeDoc === 'function' && doc) closeDoc(); const D = book.D, b = FIREBOX.get(D, at()), home = $('home'); home.lastChild.textContent = b ? 'Boxes' : 'Home'; home.href = b ? '#' : './'; home.firstChild.style.display = b ? 'none' : ''; scrollTo(0, 0);
  if (b) {
    $('title').textContent = b.n; const m = el('a', 'back away', 'Show on the Map'); m.id = 'onmap'; m.href = 'plans.html#box=' + encodeURIComponent(b.n); $('boxes').replaceChildren(el('p', 'src', FIREBOX.kind(b)), ...FIREBOX.body(D, b, n => { location.hash = n.slice(4); }), m); return;
  }
  $('title').textContent = 'Box Directory'; const all = FIREBOX.list(D), group = (k, name) => { const l = all.filter(q => q.k === k); if (!l.length) return null; const g = el('div', 'boxgrid'); l.forEach(q => { const t = el('a', 'boxtile'), w = FIREBOX.water(q); t.href = '#' + q.n.slice(4); t.dataset.box = q.n; t.append(el('b', '', q.n.slice(4)), el('span', '', q.i ? q.i.map(s => s.split(/[,:]/)[0]).join(', ') : q.t || '')); if (w) t.append(el('small', w.c, w.t)); g.append(t); }); return part(name, g); };
  const find = el('a', 'back away', 'Find a Box by Address'); find.id = 'find'; find.href = 'plans.html'; $('boxes').replaceChildren(...[find, group('fire', 'Fire Boxes'), group('high', 'High-Hazard Boxes'), group('road', 'Interstate 78'), D.boxes && D.boxes.levels ? FIREBOX.levels(D.boxes) : null].filter(Boolean));
}
async function load() {
  if (book) return; const a = await ATLAS.plans.file('index.json'); if (book) return;
  if (!a) { const s = await ATLAS.plans.status(); $('boxes').replaceChildren(el('p', '', s.linked ? 'The boxes are not on this tablet yet. They come from the company Drive the first time it is on Wi-Fi, and then work with no signal.' : 'This tablet is not linked to the company Drive yet, so there is nothing here.')); return; }
  book = PLANS.open(JSON.parse(new TextDecoder().decode(a))); draw(); self.boxBook = book;
}
addEventListener('hashchange', draw);
ATLAS.start(() => { load().catch(err => { console.error(err); $('boxes').replaceChildren(el('p', '', 'The boxes could not be opened. Connect to Wi-Fi, then open this again.')); }); });
