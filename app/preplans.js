/* ATLAS Preplans: a reference. It shows the buildings we hold a plan, drawing or map notes for, and nothing about the ones we do not. Works with no internet.
   Nothing about any building is in this public file. It all comes from the locked company Drive. */
'use strict';
const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const part = (title, ...kids) => { const s = el('section', 'part'); s.append(el('h3', '', title), ...kids.flat().filter(Boolean)); return s; };
const fact = (b, span, cls = '') => { const d = el('div', 'fact ' + cls); d.append(el('b', '', b)); if (span) d.append(el('span', '', span)); return d; };
const day = d => new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), local = s => { const [y, m, d] = s.split('-').map(Number); return day(new Date(y, m - 1, d || 1)); };
const TWO_YEARS = 2 * 365.25 * 864e5, old = t => Date.now() - t >= TWO_YEARS;
const { neat, nameOf } = ATLASMAP, where = j => `${book.address(j)}, ${book.townOf(j)}`;
let book = null, files = [], from = 0;

const papers = b => b.docs.reduce((n, m) => n + m.d.length, 0);

/* ---- the list: our own towns first, then the next closest. Names before bare addresses. ---- */
function towns() {
  const by = new Map(), h = book.home46; for (const b of files) { const c = b.j >= 0 ? b.j : book.closest(b.x, b.y, 1600), t = c >= 0 ? book.townOf(c) : 'Other'; by.has(t) || by.set(t, []); by.get(t).push(b); }
  const far = l => h ? Math.min(...l.map(b => book.meters(h.x, h.y, b.x, b.y))) : 0; return [...by].sort((a, b) => far(a[1]) - far(b[1])).map(([t, l]) => part(t, rows([...l.filter(b => !/^\d/.test(b.title)), ...l.filter(b => /^\d/.test(b.title))])));
}
function row(b) {
  const a = el('a', 'precard'), n = papers(b); a.href = '#' + b.id; a.dataset.id = b.id; a.append(el('b', '', b.title)); if (b.addr && b.name) a.append(el('span', '', b.addr)); else if (b.addr) a.append(el('span', '', b.addr.split(', ').slice(1).join(', ')));
  new Set(b.plans.map(p => p.date)).forEach(d => a.append(el('i', old(new Date(d)) ? 'old' : '', `Preplan: ${d}`))); if (n) a.append(el('i', '', `${n} document${n > 1 ? 's' : ''}`)); return a;
}
const rows = l => { const g = el('div', 'prelist'); g.append(...l.map(row)); return g; };
function list() {
  const t = $('q').value.trim(), out = []; $('clear').hidden = !t;
  if (t.length < 2) {
    const m = el('a', 'away', 'Preplans on the Map'); m.id = 'onmap'; m.href = 'plans.html#preplans'; out.push(m, ...towns()); $('boxes').replaceChildren(...out); return;
  }
  const words = PLANS.norm(t.replace(/,/g, ' ')).split(' '), hit = files.filter(b => { const has = b.find.split(' '); return words.every(w => has.some(h => h.startsWith(w))); }), seen = new Set(hit.map(b => b.j));
  const other = book.search(t, 20).filter(r => r.mile || r.place >= 0 && !seen.has(r.place) && seen.add(r.place)).slice(0, 8);
  if (hit.length) out.push(part('On File', rows(hit)));
  if (other.length) { const g = el('div', 'prelist'); other.forEach(r => { if (r.mile) { const m = el('a', 'precard'); m.href = 'plans.html#q=' + encodeURIComponent(r.title); m.append(el('b', '', r.title), el('span', '', 'Mile marker')); g.append(m); return; } const a = el('a', 'precard'), n = nameOf(r.place) || (r.title && r.title !== book.address(r.place) ? r.title : ''), at = where(r.place); a.href = 'plans.html#q=' + encodeURIComponent(at); a.append(el('b', '', n || at.split(',')[0]), el('span', '', n ? at : at.split(', ').slice(1).join(', '))); g.append(a); }); out.push(part('Look Up in Recon', g)); }
  $('boxes').replaceChildren(...(out.length ? out : [el('p', '', 'Nothing found. Type a house number and street, like 12 Main Street.')]));
}

/* ---- one building ---- */
const KINDS = { 'Knox Box': 'Knox Box', 'Locked Access Point': 'Locked Access', 'Fire Alarm Control Panel': 'Alarm Panel', FDC: 'FDC', 'Standpipe Connection': 'Standpipe', 'Sprinkler Valve Room': 'Sprinkler Valve Room', 'Gas Shutoff Valve': 'Gas Shutoff', 'Floor and Roof Truss Construction': 'Floor & Roof Truss', 'Roof Truss Construction': 'Roof Truss', Hazard: 'Hazard', Danger: 'Danger', 'General Warning': 'Warning', 'Do Not Enter': 'Do Not Enter', 'Enter With Caution': 'Enter With Caution', 'Solar Panel': 'Solar Panels', 'AED Location': 'AED' };
const HOT = /Truss|Hazard|Danger|Warning|Caution|Do Not Enter|Solar/;
function marks(here) {
  const out = []; for (const [k, name] of Object.entries(KINDS)) { const l = here.filter(m => m.kind === k && !m.same); if (!l.length) continue; const said = [...new Set(l.map(m => [m.t !== m.kind ? m.t : '', m.n.replace(/\s*\/?\s*End date:.*$/i, '')].filter(Boolean).join('. ')).filter(Boolean))]; out.push(fact(l.length > 1 ? `${name}: ${l.length} on the map` : name, said.length > 12 ? '' : said.join('\n'), HOT.test(name) ? 'orange' : k === 'Knox Box' || k === 'Locked Access Point' ? 'yellow' : k === 'AED Location' ? 'green' : 'red')); }
  return out;
}
function open1(b) {
  const out = [], a = b.j >= 0 ? book.about(b.j) : null, go = el('div', 'docs tools2'); $('title').textContent = b.title; if (b.addr) out.push(el('p', 'kind', b.addr));
  { const r = el('a', 'away', 'Show on Recon Map'), s = el('a', 'away', 'SizeUp'); r.id = 'recon'; r.href = 'plans.html#' + (a ? 'q=' + encodeURIComponent(b.addr) : 'pre=' + b.id); s.id = 'sizeup'; s.href = 'sizeup.html#q=' + encodeURIComponent(b.addr); go.append(r, ...(a ? [s] : [])); out.push(go); }
  const alerts = b.plans.flatMap(p => (p.alert || []).map(t => fact(t, p.date, 'orange'))); if (alerts.length) out.push(part('Watch For', alerts));
  const sheets = docButtons(b.docs.flatMap(m => m.d.map(([l, n]) => [neat(l), n]))), lent = [...new Set(b.docs.map(m => m.co).filter(Boolean))].map(n => (book.D.stations || []).find(q => q.no === n)).filter(Boolean).map(q => q.name.split(',')[0]).join(', '), copied = el('p', 'src', `From ${lent ? lent + ' in ' : ''}IamResponding, copied ${local(book.D.iar)}. Check on scene.`); if (sheets) out.push(part('Plans & Documents', sheets, copied));
  if (a) { const all = (b.here || a.here).filter(q => !q.src), m = marks(all), signs = b.here ? [...new Set(all.filter(q => q.kind === 'Building/House Number' && !q.same).map(q => [q.t, q.n].filter(Boolean).join('. ')))].sort() : []; if (signs.length) out.push(part('Buildings', fact(`${signs.length} marked on the map`, signs.join('\n')))); if (b.plugs && b.plugs.length) out.push(part('Hydrants', b.plugs.map(h => fact(h.t, [/\d/.test(h.flow || '') ? h.flow : '', (h.addr || '').split(',')[0], h.ok ? '' : h.bad ? h.s.toUpperCase() : 'OUT OF SERVICE'].filter(Boolean).join(', '), 'blue')))); if (m.length) out.push(part('Getting In, Systems & Hazards', m, el('p', 'src', `From IamResponding, copied ${local(book.D.iar)}. Check on scene.`))); }
  /* From public data, kept apart from the company's own: every opening from a public road, and panels seen on the state photo */
  if (a) { const w = book.ways2.into(a.x, a.y), sun = (b.here || a.here).filter(q => q.open === 'sun'); if (w) out.push(part('Ways In', w.roads.map(([r, n]) => fact(r, n > 1 ? `${n} openings` : '', 'green')), w.around ? fact('A drive goes all the way around', '', 'green') : null, w.gate ? fact('Gate on a drive here', '', 'orange') : null, el('p', 'src', `OpenStreetMap, ${book.ways2.date}. Not checked by an officer.`))); if (sun.length) out.push(part('Solar Seen From Above', fact(sun.length > 1 ? `Solar Panels: ${sun.length} on the map` : 'Solar Panels', [...new Set(sun.map(q => `${q.t}. ${q.n}`))].join('\n'), 'orange'), el('p', 'src', `${sun[0].src}.`))); }
  for (const p of b.plans) { const dl = el('dl', 'facts'); p.f.forEach(([k, t]) => dl.append(el('dt', '', k), el('dd', '', t))); const late = old(new Date(p.date)); out.push(part('Company Preplan', el('p', 'src' + (late ? ' old' : ''), `${p.date}.${late ? ' OVER 2 YEARS OLD: check on scene.' : ''}`), dl, docButtons(p.d))); }
  $('boxes').replaceChildren(...out); scrollTo(0, 0);
}
function draw() {
  if (!book) return; if (doc) closeDoc(); const id = location.hash.slice(1), b = files.find(q => q.id === id), back = $('home');
  back.lastChild.textContent = b ? $('q').value.trim().length > 1 ? 'Search' : 'Preplans' : 'Home'; back.href = b ? '#' : './'; back.firstChild.style.display = b ? 'none' : ''; $('find').hidden = !!b; if (b) return open1(b); $('title').textContent = 'Preplans'; list(); scrollTo(0, from);
}
addEventListener('scroll', () => { if (!location.hash.slice(1)) from = scrollY; }, { passive: true }); addEventListener('hashchange', draw);
$('q').addEventListener('input', () => { from = 0; if (book) list(); }); $('clear').onclick = () => { $('q').value = ''; from = 0; list(); $('q').focus(); }; $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { $('q').blur(); const k = document.querySelectorAll('#boxes .precard'); const n = /^\s*(\d+[a-z]?)\s/i.exec($('q').value + ' '); if (k.length === 1 && (!n || new RegExp('\\b' + n[1] + '\\b', 'i').test(k[0].innerText))) k[0].click(); /* never open a guess */ } });
async function load() {
  if (book) { if (await ATLASMAP.check() && location.hash.slice(1)) draw(); return; } const b = await ATLASMAP.book({ quiet: () => !location.hash.slice(1) && !$('q').value && $('viewer').hidden }); if (book) return;
  if (!b) { const s = await ATLAS.plans.status(); $('boxes').replaceChildren(el('p', '', s.linked ? 'The preplans are not on this tablet yet. They come from the company Drive the first time it is on Wi-Fi, and then work with no signal.' : 'This tablet is not linked to the company Drive yet, so there is nothing here.')); return; }
  book = b; files = await ATLASMAP.files(); draw(); self.preBook = book;
}
ATLAS.start(() => { load().catch(err => { console.error(err); $('boxes').replaceChildren(el('p', '', 'The preplans could not be opened. A fresh copy comes by itself on Wi-Fi.')); }); });
