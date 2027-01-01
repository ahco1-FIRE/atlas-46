/* ATLAS Recon, the Placard screen: type the 4-digit number or a name, get the distances and the guide page from the 2024 Emergency Response Guidebook, and put the distance on the map.
   The book's words and numbers come from tools/erg.py, which checks them. Nothing here is made up or rounded. */
'use strict';
let erg = null, spill = null;
async function ergReady() { if (erg) return erg; const b = await ATLAS.plans.file('erg.json'); if (b) { erg = json(b); erg.m.forEach(m => { m.w = m[2].toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(); }); } return erg; }
/* No number to read: what the placard says, and the guide the book gives for it (pages 8 and 9). */
const SIGNS = [['DANGEROUS, or nothing you can read', '111'], ['EXPLOSIVES 1.1, 1.2, 1.3 or 1.5', '112'], ['EXPLOSIVES 1.4 or 1.6', '114'], ['FLAMMABLE GAS (red, 2)', '118'], ['NON-FLAMMABLE GAS (green, 2)', '120'], ['OXYGEN (yellow, 2)', '122'], ['INHALATION HAZARD or toxic gas (2)', '123'], ['FLAMMABLE or COMBUSTIBLE liquid (red, 3)', '127'], ['GASOLINE, FUEL OIL or HOT', '128'], ['FLAMMABLE SOLID (red stripes, 4)', '134'], ['SPONTANEOUSLY COMBUSTIBLE (white over red, 4)', '136'], ['DANGEROUS WHEN WET (blue, 4)', '139'], ['OXIDIZER (yellow, 5.1)', '143'], ['ORGANIC PEROXIDE (red over yellow, 5.2)', '148'], ['POISON or TOXIC (6)', '153'], ['CORROSIVE (white over black, 8)', '153'], ['INFECTIOUS SUBSTANCE (6)', '158'], ['RADIOACTIVE (7)', '163'], ['Lithium metal batteries (9)', '138'], ['Lithium ion batteries (9)', '147'], ['Other class 9 (black and white stripes)', '171']];
function findStuff(t) {
  t = t.toUpperCase().replace(/^\s*(UN|NA)\s*(?=\d)/, '').trim(); if (/^\d{1,4}$/.test(t)) return t.length < 3 ? [] : erg.m.filter(m => m[0].startsWith(t)); const w = t.replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean); if (w.join('').length < 3) return [];
  return erg.m.filter(m => w.every(q => (' ' + m.w).includes(' ' + q))).sort((a, b) => (b.w.startsWith(w[0]) - a.w.startsWith(w[0])) || a.w.length - b.w.length);
}
/* place: where the spill is, if that is already known. */
async function placard(place) {
  if (!await ergReady()) return say('The hazmat guide is not on this tablet yet. It loads by itself on Wi-Fi.'); if (lay) noHose();
  const q = el('input'), list = el('div', 'rows'), signs = el('div', 'rows'), draw = () => {
    const got = findStuff(q.value), seen = new Map(); for (const m of got) { const k = m[0] + m[1]; if (/^\D/.test(q.value.trim())) { if (seen.size < 30) seen.set(k + m[2], { m, names: [m[2]] }); } else seen.has(k) ? seen.get(k).names.push(m[2]) : seen.size < 30 && seen.set(k, { m, names: [m[2]] }); }
    list.replaceChildren(...[...seen.values()].map(({ m, names }) => { const b = el('button', '', `${m[0] || 'Explosives'}  ${names[0]}`); b.append(el('small', '', `${names.length > 1 ? `Also: ${names.slice(1, 4).join('; ')}${names.length > 4 ? '...' : ''}. ` : ''}Guide ${m[1].slice(0, 3)}${m[3] ? '. TOXIC IF INHALED' : ''}`)); b.dataset.un = m[0]; b.onclick = () => { q.blur(); spill = { id: m[0], g: m[1], names, green: got.some(o => o[0] === m[0] && o[3]), place, large: true, night: dark(), row: -1, box: 0, wind: 0 }; stuffCard(); }; return b; }), ...(q.value.trim().length > 2 && !got.length ? [el('p', 'cross', 'Not in the guide. Check the number.')] : []));
    signs.hidden = signs2.hidden = q.value.trim().length > 0;
  }, signs2 = el('p', 'cross', 'No number? Tap what the placard says');
  q.type = 'text'; q.id = 'un'; q.autocomplete = 'off'; q.placeholder = 'Number or name, like 1203'; q.setAttribute('aria-label', 'Placard number or name'); q.oninput = draw; signs.id = 'signs';
  SIGNS.forEach(([t, g]) => { const b = el('button', '', t); b.append(el('small', '', `Guide ${g}`)); b.onclick = () => { spill = { id: '', g, names: [t], green: false, place, sign: true }; stuffCard(); }; signs.append(b); }); list.id = 'stuff';
  card([head('Hazmat Placard', place ? place.name : 'Stay upwind, uphill and upstream'), q, list, signs2, signs, el('p', 'src', `${erg.book}.`)]); if (place) map.pin(place); q.focus({ preventScroll: true });
}
/* Is it night where we are? The book counts sunset to sunrise. */
function dark(t = new Date()) {
  const la = (book.D.from[1] + book.D.size[1] / 2e5) * Math.PI / 180, lo = book.D.from[0] + book.D.size[0] / 2e5, d = t / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * Math.PI / 180, l = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * Math.PI / 180, e = 23.439 * Math.PI / 180, dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), h = ((280.46061837 + 360.98564737 * d + lo) * Math.PI / 180) - ra;
  return Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h)) * 180 / Math.PI < -.833;
}
const miles = t => `${String(t).replace(/\.0(?=\+?$)/, '')} mile${/^1(\.0)?$/.test(t) ? '' : 's'}`, FEETS = { 1760: '1/3 mile (500 meters)', 2640: '1/2 mile', 5280: '1 mile' }, say5 = f => FEETS[f] || `${f.toLocaleString()} ft`;
/* The rows of Table 1 for this number. If the exact name is not known, the book says to use the biggest distances. */
function rowsOf(id) { const by = new Map(); (erg.t1[id] || []).forEach(r => { const k = r.slice(1).join(); by.has(k) ? by.get(k).names.push(r[0]) : by.set(k, { names: [r[0]], x: r.slice(1) }); }); return [...by.values()]; }
const size = (r, s) => { const v = t => parseFloat(t) || 0; return s.large && r.x[3] ? v(r.x[s.night ? 5 : 4]) * 1e4 + r.x[3] : v(r.x[s.night ? 2 : 1]) * 1e4 + r.x[0]; };
function pickRow(s) { const l = rowsOf(s.id); if (s.row >= 0 && l[s.row]) return s.row; let b = 0; l.forEach((r, k) => { if (size(r, s) > size(l[b], s)) b = k; }); return b; }
/* What the green pages say for this spill: { isolate in feet, protect in miles }. */
function green(s) {
  const l = rowsOf(s.id); if (!l.length) return null; const r = l[pickRow(s)], t3 = erg.t3[s.id];
  if (s.large && r.x[3] == null) { if (!t3) return null; const c = t3[s.box]; return { feet: c[1], miles: c[2 + (s.night ? 3 : 0) + s.wind], row: r }; }
  return s.large ? { feet: r.x[3], miles: r.x[s.night ? 5 : 4], row: r } : { feet: r.x[0], miles: r.x[s.night ? 2 : 1], row: r };
}
function stuffCard() {
  const s = spill, G = erg.g[s.g.slice(0, 3)], out = [head([s.id, s.names[0]].filter(Boolean).join(' '), `Guide ${s.g.slice(0, 3)}: ${G.t}`)], pick = (id, list, now, set) => { const g = el('div', 'chips'); g.id = id; list.forEach(([t, v]) => { const b = el('button', '', t); b.setAttribute('aria-pressed', v === now); b.onclick = () => { set(v); stuffCard(); }; g.append(b); }); return g; };
  const show = (label, f, m) => { const b = el('button', 'hosego zonego', label); b.onclick = () => putZone(f, m); return b; };
  if (s.names.length > 1) out.push(el('p', 'src', `Same number: ${s.names.slice(1).join('; ')}`)); if (/P$/.test(s.g)) out.push(warning('Can polymerize', 'It may react with itself and explode when heated.'));
  const z = s.green ? green(s) : null;
  if (z) {
    const l = rowsOf(s.id), wet = z.row.names.every(n => /when spilled in water/i.test(n)), only = l.every(r => r.names.every(n => /when spilled in water/i.test(n))), t3 = s.large && z.row.x[3] == null ? erg.t3[s.id] : null, kids = [pick('spillsize', [['Small spill', false], ['Large spill', true]], s.large, v => { s.large = v; }), pick('spilltime', [['Day', false], ['Night', true]], s.night, v => { s.night = v; })];
    if (l.length > 1) { const g = el('div', 'rows'); g.id = 'which'; l.forEach((r, k) => { const b = el('button', '', r.names.join('; ')); b.setAttribute('aria-pressed', k === pickRow(s)); b.onclick = () => { s.row = k; stuffCard(); }; g.append(b); }); kids.push(el('p', 'cross', s.row < 0 ? 'Which one? If you do not know, stay with the biggest distances, already picked' : 'Which one?'), g); }
    if (t3) kids.push(el('p', 'cross', 'What is leaking?'), pick('spillbox', t3.map((r, k) => [r[0], k]), s.box, v => { s.box = v; }), el('p', 'cross', 'Wind'), pick('spillwind', [['Low, under 6 mph', 0], ['6 to 12 mph', 1], ['Over 12 mph', 2]], s.wind, v => { s.wind = v; }));
    kids.push(fact(`Isolate ${z.feet.toLocaleString()} ft`, 'In all directions', '', 'red'), fact(`Protect ${miles(z.miles)} downwind`, `Evacuate or shelter in place.${/\+/.test(z.miles) ? ' It can be farther in some weather.' : ''}`, '', 'orange'), show('Put it on the map', z.feet, parseFloat(z.miles)), el('p', 'src', `Small is 55 gallons or less. ${only ? 'These distances are for a spill IN WATER. On dry land, use the guide distances below. ' : ''}If it is on fire, use the fire distance below first.`));
    out.push(part(only ? 'Toxic gas if spilled in water' : 'Toxic if inhaled', kids)); if (erg.gas[s.id] && (wet || l.some(r => r.names.some(n => /in water/i.test(n))))) out.push(fact('In water it makes toxic gas', erg.gas[s.id].map(k => GAS[k] || k).join(', '), '', 'orange'));
  }
  const g = el('div', 'rows'); g.id = 'guidefeet'; G.r.forEach(([t, f, down]) => { const b = el('button', '', `${t.replace(', downwind', '')}: ${say5(f)}${down ? ' downwind' : ''}`); b.append(el('small', '', 'Tap to put it on the map')); b.onclick = () => down ? putZone(G.r[0][1], f / 5280) : putZone(f, 0); g.append(b); }); out.push(part('Distances from the guide', g));
  for (const [name, l] of G.s) { const d = el('details', 'guide'), ul = el('div', 'lines'); d.append(el('summary', '', name[0] + name.slice(1).toLowerCase()), ul); l.forEach(([k, t, strong]) => ul.append(el('p', k + (strong ? ' strong' : ''), t))); out.push(d); }
  const call = el('a', 'back away half', 'CHEMTREC, 24 hours: 1-800-424-9300'); call.href = 'tel:+18004249300'; const again = el('button', 'back', 'Look up another'); again.id = 'another'; again.onclick = () => placard(s.place);
  out.push(call, again, el('p', 'src', `${erg.book}, Guide ${s.g.slice(0, 3)}, page ${G.p}${s.green ? ', and the green pages' : ''}. For the first minutes only. Use the shipping papers and the hazmat team as soon as you can.`)); card(out); if (s.place) map.pin(s.place);
}
const GAS = { Br2: 'Bromine', Cl2: 'Chlorine', HBr: 'Hydrogen bromide', HCl: 'Hydrogen chloride', HCN: 'Hydrogen cyanide', HF: 'Hydrogen fluoride', HI: 'Hydrogen iodide', H2S: 'Hydrogen sulfide', NH3: 'Ammonia', NO2: 'Nitrogen dioxide', PH3: 'Phosphine', SO2: 'Sulfur dioxide' };
function warning(t, more) { const w = el('div', 'warn'); w.append(el('b', '', t), more); return w; }
/* Onto the map. If the spot is not known yet, the cross asks for it. */
function putZone(feet, down) {
  const s = spill, go = p => { s.place = p; danger(p.x, p.y, p.name, feet, { down, what: [s.id, s.names[0]].filter(Boolean).join(' '), from: ring && ring.haz ? ring.haz.from : null, back: stuffBack }); }; if (s.place) return go(s.place);
  aimAt((x, y) => { const j = book.closest(x, y, 60); go({ x, y, name: j >= 0 ? 'near ' + book.address(j) : 'this spot' }); }, stuffCard);
}
const stuffBack = () => { if (spill) stuffCard(); };
/* The downwind area, the way page 289 draws it: as long as the distance, and that wide at the far end. way: the direction the wind blows TOWARD, in degrees from north. */
function plume(x, y, feet, down, way) {
  const r = feet / PLANS.FEET, d = down * 1609.344, a = way * Math.PI / 180, KX = book.squeeze * PLANS.YARD, KY = PLANS.YARD, at = (f, s) => ({ x: x + (Math.sin(a) * f + Math.cos(a) * s) / KX, y: y + (Math.cos(a) * f - Math.sin(a) * s) / KY }), half = d / 2, end = Math.asin(.5), o = [at(0, -r)]; for (let k = -8; k <= 8; k++) o.push(at(d * Math.cos(end * k / 8), d * Math.sin(end * k / 8))); o.push(at(0, r)); return { shape: o, half };
}
function withinShape(p) { const D = book.D.places, on2 = (l, x, y) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i].y > y !== l[j].y > y && x < (l[j].x - l[i].x) * (y - l[i].y) / (l[j].y - l[i].y) + l[i].x) c = !c; return c; }; let n = 0; for (let j = 0; j < book.N; j++) if (on2(p, D.x[j], D.y[j])) n++; return { count: n, people: book.D.items.filter(m => ['School or day care', 'Nursing home', 'Child care center', 'Senior or apartment housing', 'Public place'].includes(m.kind) && on2(p, m.x, m.y)) }; }
