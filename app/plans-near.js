/* The two Closest buttons: the closest landing zone and the closest PUBLISHED fill site, by road. The alternatives are one more tap, on their own list, in orange. Nothing shows until somebody asks. */
'use strict';
const near = { from: null, buttons: () => [['L', 'Closest Landing Zone'], ['F', 'Closest Published Fill Site']].map(([t, name]) => { const b = el('button', '', name); b.id = t === 'L' ? 'lzhere' : 'fillhere'; b.onclick = () => closest(t); return b; }) };
const from2 = m => `On ${companyOf(m.co)}'s list`;
let paths = null; const ways2 = () => paths ||= ROUTE.open(book, chart);
function noWay() { if (map) map.over({ way: null }); }
/* The address on the screen comes first. With nothing open, the tablet's own position. */
function closest(t) {
  if (!book) return; if (near.from) return nearCard(t, near.from);
  if (!navigator.geolocation) return say('Type an address or tap the map first, then tap this again.');
  find((p, late) => { if (late) return; const x = (p.coords.longitude - book.D.from[0]) * 1e5, y = (p.coords.latitude - book.D.from[1]) * 1e5; if (!book.reach(x, y)) return say('This tablet is outside the area on this map. Type an address or tap the map first, then tap this again.'); map.me({ x, y, far: p.coords.accuracy }); nearCard(t, { x, y, name: p.rough ? `this tablet (ROUGH, good to about ${GPS.far(p.coords.accuracy)})` : 'this tablet' }); });
}
/* first: what goes above the list. still: leave the map where it is until one is tapped. */
function nearCard(t, from, { first = [], still = false, name = '' } = {}) {
  const R = ways2(), P = book.D.places, start = from.any ? R.onto(from.x, from.y, { any: true, far: 120 }) : R.start(from.x, from.y, from.j >= 0 ? book.D.streets[P.s[from.j]] : ''); if (!start) return say('No road close enough to measure from.');
  const goal = m => ({ m, x: m.x, y: m.y, ...(m.site ? { g: m.site.g, inn: m.site.inn } : {}) }), all = book.spots(t).map(goal), small = { low: t === 'L' } /* an ambulance or an engine meets the helicopter; a fill site means the tender */, list = R.to(start, all, small), rows = el('div', 'spots'), out = [];
  if (!list.length && t === 'L') return say('No way there by road on this map.');
  const row = (r, k) => {
    const m = r.to.m, b = el('button', 'spot'), name = m.kind ? m.t || m.n.split('. ')[0] || (m.a ? `Water near ${m.a.split(',')[0]}` : m.kind) : `Hydrant ${m.t}`; b.type = 'button'; b.setAttribute('aria-expanded', 'false'); b.append(el('b', '', name), el('span', '', `${ROUTE.miles(r.feet)} by road, ${book.compass(from.x, from.y, m.x, m.y)}${m.season && !good(m) ? '. SEASONAL' : ''}${m.kind === 'Possible draft spot' ? '. Possible draft spot' : m.co ? `. ${from2(m)}` : ''}`)); if (good(m)) b.append(el('span', 'maybe', `${m.sure ? 'Confirmed in service' : 'Potentially in service, not confirmed'}${m.season ? '. SEASONAL' : ''}`)); if (m.sure) b.lastChild.className = 'sure'; const more = el('div', 'spotmore'); more.hidden = true;
    b.onclick = () => { const open = more.hidden; document.querySelectorAll('#card .spotmore').forEach(q => { q.hidden = true; q.previousSibling.setAttribute('aria-expanded', 'false'); }); show(r); if (!open) return; if (!more.children.length) more.append(...detail(r, t)); more.hidden = false; b.setAttribute('aria-expanded', 'true'); b.scrollIntoView({ block: 'nearest' }); };
    const w = el('div'); w.append(b, more); return w;
  };
  const show = r => { const m = r.to.m; map.keep([m]); map.over({ way: r.line.concat([[m.x, m.y]]) }); map.pin({ x: from.x, y: from.y }); fitWay([[from.x, from.y], [m.x, m.y], ...r.line]); };
  list.slice(0, 3).forEach((r, k) => rows.append(row(r, k))); out.push(part(t === 'L' ? 'By road, closest first' : 'Published fill sites, closest first', list.length ? rows : el('p', '', 'None on this map can be reached by road from here.')));
  /* A posted or closed bridge that would save real distance: say so, and let the officer decide. */
  const short = R.to(start, all, { bridges: true })[0]; if (short && short.over && list.length && list[0].feet - short.feet > 2600) out.push(fact(`${short.to.m.t}: ${ROUTE.miles(short.feet)} over the ${short.over.street} bridge`, short.over.closed ? 'That bridge is marked closed.' : short.over.low ? 'That crossing is low. Go by the sign.' : 'That bridge is posted for weight. Read the sign.', '', 'orange'));
  if (t === 'F') { const strong = book.nearest(book.D.hydrants.filter(h => h.ok && ['orange', 'green', 'blue'].includes(PLANS.flow(h))), from.x, from.y, 14, 16000).map(r => goal(r.h)), h = R.to(start, strong)[0]; if (h) { const g = el('div', 'spots'); g.append(row(h, 0)); out.push(part('Closest hydrant marked 500 GPM or more', g)); } }
  if (t === 'F') { const b = el('button', 'altgo', 'Show Alternative Fill Sites'), box = el('div'); b.id = 'altgo'; b.type = 'button'; box.id = 'alts'; box.hidden = true; b.onclick = () => { b.hidden = true; box.hidden = false; const g = el('div', 'spots'), near2 = book.nearest(book.spots('A'), from.x, from.y, 25, 16000).map(q => goal(q.h)), l = R.to(start, near2).slice(0, 3); l.forEach(r => g.append(row(r))); g.classList.add('alt'); box.append(part(NOTPUB, el('p', 'src warnalt', ALTNOTE), l.length ? g : el('p', '', 'None on the map can be reached by road from here.'))); box.scrollIntoView({ block: 'nearest' }); }; out.push(b, box); }
  out.push(el('p', 'src', `Tap one for its details. Measured along the road with one-way streets, and kept off posted and closed bridges${t === 'L' ? '' : ', and out from under crossings 12 ft or lower'}. The pins were checked on the 2025 aerial photos. Nobody has driven these routes for ATLAS.`));
  card([head(name || (t === 'L' ? 'Closest Landing Zone' : 'Closest Published Fill Site'), name ? from.name || '' : `From ${from.name || 'the spot on the map'}`), ...first, ...out]); if (list.length && !still) show(list[0]); near.from = from;
}
function detail(r, t) {
  const m = r.to.m, s = m.site || {}, o = [], la = book.D.from[1] + m.y / 1e5, lo = -(book.D.from[0] + m.x / 1e5), dm = v => GPS.dm(v); if (!m.kind) return [hydrant(m), iar()];
  o.push(fact(s.off ? `Turn in from ${s.off}` : m.a ? m.a.split(',')[0] : 'On the map', s.inn >= 300 ? `Then about ${s.inn > 2600 ? (s.inn / 5280).toFixed(1) + ' miles' : (Math.round(s.inn / 50) * 50).toLocaleString() + ' ft'} in.` : '', '', t === 'L' ? 'green' : 'blue'));
  if (s.gal) o.push(fact(`${s.gal.toLocaleString()} gallons`, s.note, s.tags ? `On the list as ${s.tags}` : '', 'blue')); else if (s.note || m.n) o.push(fact(s.note || m.n, '', s.tags ? `On the list as ${s.tags}` : '', /LOCKED/.test(s.note || m.n) ? 'red' : ''));
  if (t === 'L') o.push(fact(`N${dm(la)} W${dm(lo)}`, `${la.toFixed(5)}, -${lo.toFixed(5)}`, 'For the helicopter. Look for wires, poles and loose objects first: small wires are not on this map.'), powerNear(m.x, m.y));
  if (t === 'F' && m.kind) o.unshift(good(m) ? m.sure ? fact('CONFIRMED IN SERVICE', m.sure, '', 'blue') : fact('POTENTIALLY IN SERVICE', LISTED, '', 'orange') : fact('NOT PUBLISHED', ALTNOTE, from(m), 'orange')); if (m.season) o.push(fact('SEASONAL', 'The water can be low or gone.', 'As marked on IamResponding', 'orange'));
  if (r.under) o.push(fact(`Goes under the low crossing on ${r.under}`, 'Go by the sign.', '', 'orange'));
  if (r.bridge) o.push(fact(`The only way in crosses the ${r.bridge.street} bridge`, r.bridge.closed ? 'Marked closed.' : r.bridge.low ? 'Low. Go by the sign.' : 'Posted for weight.', '', 'red')); o.push(m.pin ? el('p', 'src', `${m.src}. ${m.checked ? 'Checked.' : 'Nobody has checked it.'}`) : iar()); return o;
}
/* Both ends on the part of the map the card leaves open. */
function fitWay(l) {
  const X = l.map(q => q[0]), Y = l.map(q => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), o = gap(), w = o.w - 90, h = o.h - 90, k = PLANS.YARD, m = Math.min(w / ((x1 - x0) * book.squeeze * k || 1), h / ((y1 - y0) * k || 1), 1.1), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
  middle(x, y, m, o);
}
