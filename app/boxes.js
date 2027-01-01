/* What is known about each fire box: where it is, water, which of our rigs goes first, who is sent on each alarm, and how old each of those facts is. Shared by Recon and the Box Info, so both always say the same thing. All of it comes from the company Drive. */
'use strict';
const FIREBOX = (() => {
  const lists = new WeakMap(), maps = new WeakMap(), ORDER = { high: 0, road: 1, fire: 2 }, short = n => n.replace('BOX ', ''), PLACE = { 45: 'Clinton Fire Department (45)', 18: 'Lebanon Fire Company (18)' };
  /* One entry for each box number. A box can be drawn as several areas. */
  function list(D) {
    if (lists.has(D)) return lists.get(D); const by = new Map(), info = (D.boxes && D.boxes.list) || {};
    for (const z of D.zones) { if (!by.has(z.n)) by.set(z.n, { n: z.n, k: 'fire', ...info[z.n], d: [], p: [] }); const b = by.get(z.n); b.p.push(z.p); z.d.forEach(([l, n]) => { if (!b.d.some(q => q[1] === n)) b.d.push([/rescue/i.test(l) ? 'Rescue Card' : 'Fire Card', n]); }); }
    const l = [...by.values()].sort((a, b) => a.n.localeCompare(b.n)); lists.set(D, l); return l;
  }
  const key = (b, k) => b.co ? (b.dt || {})[k] : k, get = (D, n) => list(D).find(b => b.n === n) || null, kind = b => (b.k === 'high' ? 'High-hazard box' : b.k === 'road' ? 'Interstate 78 box' : 'Fire box') + (b.co ? `, ${PLACE[b.co] || 'Station ' + b.co}` : '');
  /* ---- how old it is ---- */
  const day = d => new Date(+d.slice(0, 4), d.slice(5, 7) - 1, +d.slice(8, 10) || 1).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), years = d => (Date.now() - new Date(d)) / 31557600000, OLD = 2;
  const slim = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}/${d.slice(0, 4)}`, said = (q, tiny) => q.e ? q.e : q.d ? `${q.m ? 'File made' : 'Updated'} ${tiny ? slim(q.d) : day(q.d)}` : `No date on it. Copied ${day(q.c)}`, age = q => { if (!q.d) return ''; const y = Math.floor(years(q.d)); return y >= 1 ? `${y} year${y > 1 ? 's' : ''} old` : 'less than a year old'; };
  const old = q => !!q.d && years(q.d) >= OLD, dated = (q, tiny) => said(q, tiny) + (age(q) ? `, ${age(q)}` : '');
  /* The line under every part: when it was last updated. Amber from two years on. */
  function stamp(D, ...keys) { const all = (D.boxes && D.boxes.dates) || {}; return keys.map(k => all[k]).filter(Boolean).map(q => { const p = el('p', 'stamp' + (old(q) ? ' old' : '')); p.append(el('b', '', dated(q)), el('span', '', keys.length > 1 ? `${q.n}. ${q.s}.` : `${q.s}.`)); return p; }); }
  function ages(D) { const all = Object.values((D.boxes && D.boxes.dates) || {}); if (!all.length) return null; const d = el('details', 'guide'), l = el('div', 'lines'); d.id = 'ages'; d.append(el('summary', '', 'How Old Is This?'), l); all.sort((a, b) => (a.d || '9') < (b.d || '9') ? -1 : 1).forEach(q => l.append(fact(q.n, dated(q), `${q.s}.`, old(q) ? 'orange' : q.d || q.e ? 'green' : ''))); return d; }
  /* ---- where a spot is ---- */
  function edge(book, b, x, y) {
    const K = book.squeeze * PLANS.YARD, V = PLANS.YARD; let m = 1e12;
    for (const p of b.p) for (let i = 0, n = p.length / 2; i < n; i++) { const k = (i + 1) % n, ax = (p[i * 2] - x) * K, ay = (p[i * 2 + 1] - y) * V, dx = (p[k * 2] - p[i * 2]) * K, dy = (p[k * 2 + 1] - p[i * 2 + 1]) * V, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(ax + t * dx, ay + t * dy)); }
    return m * PLANS.FEET;
  }
  /* The box or boxes at a spot. Some streets in our town were left between the lines when the boxes were drawn: those get the closest box, and say so. */
  function at(book, x, y, town, far = 0) {
    const D = book.D, all = list(D), names = new Set(book.zonesAt(x, y).map(z => z.n)), ours = !D.boxes || (D.boxes.towns || []).includes(town), inn = all.filter(b => names.has(b.n)).sort((p, q) => (ours ? !!p.co - !!q.co : 0) || ORDER[p.k] - ORDER[q.k]);
    if (inn.length) { const e = far && all.filter(b => b.k === 'fire' && !names.has(b.n)).map(b => [edge(book, b, x, y), b]).sort((p, q) => p[0] - q[0])[0]; return { b: inn[0], name: inn[0].n + (inn[0].k === 'high' ? ' (HIGH HAZARD)' : inn[0].k === 'road' ? ' (I-78)' : ''), small: [inn.length > 1 && `Also ${inn.slice(1).map(b => b.n).join(', ')}.`, e && e[0] < Math.max(far, 100) && `Near the line with ${e[1].n}.`].filter(Boolean).join(' ') }; }
    if (!D.boxes || !(D.boxes.towns || []).includes(town)) return null;
    const l = all.filter(b => b.k === 'fire' && !b.co).map(b => [edge(book, b, x, y), b]).sort((p, q) => p[0] - q[0]); if (!l.length) return null;
    return l[1] && l[1][0] - l[0][0] < 150 ? { b: l[0][1], name: `${l[0][1].n} or ${short(l[1][1].n)}`, small: 'This spot is between the two lines on the box map.' } : { b: l[0][1], name: `Closest: ${l[0][1].n}`, small: 'This spot is just outside its line on the box map.' };
  }
  /* Which boxes a street runs through, and which house numbers are in each. */
  function split(book, rows) {
    const P = book.D.places, by = new Map(); let out = 0, gap = 0;
    for (const j of rows) { const r = at(book, P.x[j], P.y[j], book.townOf(j)); if (!r) { out++; continue; } if (/^Closest| or /.test(r.name)) gap++; const own = r.b.k === 'high' && r.b.of ? r.b.of : r.b.n, n = parseInt(P.n[j], 10) || 0; if (!by.has(own)) by.set(own, { n: own, lo: 1e9, hi: 0, c: 0 }); const q = by.get(own); q.c++; if (n) { q.lo = Math.min(q.lo, n); q.hi = Math.max(q.hi, n); } }
    return { boxes: [...by.values()].sort((a, b) => b.c - a.c), out, gap };
  }
  function streets(book, b) {
    if (!maps.has(book)) { const P = book.D.places, m = new Map(), all = new Map(); for (let j = 0; j < book.N; j++) { const z = book.zonesAt(P.x[j], P.y[j]); const s = P.s[j] + '|' + P.t[j]; all.set(s, (all.get(s) || 0) + 1); for (const q of z) { if (!m.has(q.n)) m.set(q.n, new Map()); const g = m.get(q.n); g.set(s, (g.get(s) || 0) + 1); } } maps.set(book, { m, all }); }
    const { m, all } = maps.get(book); const by = new Map(); for (const [s, c] of m.get(b.n) || []) { const t = book.D.streets[+s.split('|')[0]]; by.set(t, by.get(t) || c < all.get(s)); } return [...by].map(([t, part]) => ({ t, part })).sort((p, q) => p.t.localeCompare(q.t));
  }
  /* ---- water for the whole box. The answer for one address is in Recon. ---- */
  function water(b) {
    const have = b.h ? `${b.h} hydrant${b.h > 1 ? 's' : ''} on our map${b.v ? b.v === b.h ? ', all PRIVATE' : `, ${b.v} PRIVATE` : ''}` : 'No hydrants on our map';
    if (b.w == null) return b.h == null ? null : { c: b.h ? 'part' : 'dry', t: b.h ? b.v === b.h ? 'Private hydrants' : 'Hydrants here' : 'No hydrants mapped', s: `${have}.` };
    const c = b.w >= 85 ? 'wet' : b.w >= 20 ? 'part' : 'dry'; return { c, t: c === 'wet' ? 'Hydrants in most of it' : c === 'part' ? 'Hydrants in parts of it' : b.h ? 'Few hydrants' : 'No hydrants inside', s: `${have}. About ${b.w} of every 100 addresses can be reached with 5-inch from two engines.` };
  }
  /* ---- who is sent, straight off the county cards ---- */
  const TYPES = [['fire', 'Fire'], ['mva', 'Crash'], ['water', 'Water'], ['rescue', 'Rescue']], TH = ['1st', '2nd', '3rd', '4th', '5th'];
  function sent(D, b, start) {
    if (!b.f && !b.r) return null; const B = D.boxes, box = el('section', 'part'), body = el('div', 'sent'), now = { t: start === 'mva' && b.r ? 'mva' : b.f ? 'fire' : 'mva', l: 0 }; now.l = now.t === 'fire' ? 2 : 0; box.id = 'sent';
    const chips = (l, on, pick, cls) => { const g = el('div', 'chips ' + cls); l.forEach(([k, t]) => { const q = el('button', '', t); q.type = 'button'; q.dataset.pick = k; q.setAttribute('aria-pressed', k === on); q.onclick = () => { pick(k); draw(); }; g.append(q); }); return g; };
    const units = (l, cls) => { const g = el('div', 'units ' + cls); l.forEach(t => g.append(el('span', '', t))); return g; };
    function draw() {
      const fire = now.t === 'fire', lv = fire ? b.f[now.l] : b.r[now.t][now.l], rows = el('div', 'alarms'), kids = [chips(TYPES.filter(([k]) => k === 'fire' ? b.f : b.r), now.t, k => { now.t = k; now.l = k === 'fire' ? 2 : 0; }, 'four'), chips([0, 1, 2].map(k => [k, `Level ${k + 1}`]), now.l, k => { now.l = k; }, 'three')];
      if (fire && B.levels[now.l]) kids.push(el('p', 'cross', B.levels[now.l][1]));
      (fire ? lv.a : lv).forEach((q, k) => { const u = fire ? q[0] : q, c = fire ? q[1] : []; if (!u.length && !c.length) return; const r = el('div', 'alarm'), d = el('div'); d.append(units(u, '')); if (c.length) { const v = units(c, 'cover'); v.prepend(el('em', '', 'Cover')); d.append(v); } r.append(el('b', '', `${TH[k]} Alarm`), d); rows.append(r); });
      kids.push(rows); if (fire) { (lv.n || []).forEach(t => kids.push(el('p', 'src', t))); if (!b.co && lv.a.some(q => q[1].length)) kids.push(el('p', 'src', 'Cover units stage at Station 46-1 unless noted.')); }
      const card = docButtons(b.d.slice().filter(([l]) => (l === 'Fire Card') === fire)); if (card) { card.querySelector('button').textContent = `See the ${fire ? 'Fire' : 'Rescue'} Card`; kids.push(card); }
      body.replaceChildren(...kids, ...stamp(D, key(b, fire ? 'fire' : 'rescue')));
    }
    draw(); box.append(el('h3', '', 'Who Is Sent'), body); return box;
  }
  /* A neighbor's box: when our rigs are called, read out of their plan. */
  function called(D, b) {
    const l = el('div', 'lines'), mine = q => q.filter(t => /\b46(-\d)?\b/.test(t) && !/ to /.test(t));
    b.f.forEach((v, k) => { const got = v.a.map((q, i) => [i, mine(q[0])]).filter(q => q[1].length), first = got[0]; l.append(fact(`Level ${k + 1}`, first ? got.map(([i, u]) => `${TH[i]} Alarm: ${u.map(t => t === '46 Fire' ? 'all of Station 46' : t).join(', ')}`).join('. ') : 'We are not on it.', '', first && first[0] === 0 ? 'orange' : '')); });
    return part('When We Are Called', l, stamp(D, key(b, 'fire')));
  }
  function codes(D) {
    const B = D.boxes || {}; if (!B.key) return null; const d = el('details', 'guide'), l = el('div', 'lines'); d.id = 'codes'; d.append(el('summary', '', 'What the Codes Mean'), l);
    const pairs = rows => { const g = el('dl', 'facts'); rows.forEach(([a, b]) => g.append(el('dt', '', a), el('dd', '', b))); return g; };
    l.append(el('p', 'cross', 'Letters'), pairs(B.key), el('p', 'cross', 'Tender task forces'), ...(B.ttf || []).map(([k, n, t, f]) => fact(`${k}: ${n}, ${t.reduce((a, q) => a + q[1], 0).toLocaleString()} gallons`, t.map(([a, g]) => `${a} (${g.toLocaleString()})`).join(', '), `Fill engines: ${f.join(', ')}`, 'blue')), el('p', 'cross', 'Company numbers'), pairs(B.co || []), ...stamp(D, 'codes')); return d;
  }
  /* Everything about one box. go(name) opens another box. */
  function body(book, b, start, go) {
    const D = book.D, B = D.boxes || {}, out = [], w = water(b), all = list(D), kin = b.of ? [b.of] : all.filter(q => q.of === b.n).map(q => q.n);
    if (b.t || b.i) { const kids = [b.t && el('p', 'cross', b.t), b.i && el('ul', 'inbox')]; if (b.i) b.i.forEach(t => kids[1].append(el('li', '', t))); if (kin.length && go) { const g = el('div', 'docs tools2'); kin.forEach(n => { const k = el('button', '', b.of ? `Inside ${n}` : `High hazard: ${n}`); k.onclick = () => go(n); g.append(k); }); kids.push(g); } out.push(part(b.i ? 'Places in This Box' : 'Area', kids, b.co ? [] : stamp(D, 'fire'))); }
    if (w && !(b.co && b.k === 'road')) out.push(part('Water', fact(w.t, w.s, '', w.c === 'wet' ? 'green' : w.c === 'part' ? 'orange' : 'red'), stamp(D, b.co ? key(b, 'lines') : 'hyd')));
    { const bad = D.hydrants.filter(h => h.bad && book.zonesAt(h.x, h.y).some(z => z.n === b.n)); if (bad.length) { const p = part('Hydrants Reported Bad', bad.map(h => fact(h.t ? `Hydrant ${h.t}` : 'Hydrant with no number', [(h.addr || '').split(',')[0], h.bad.note].filter(Boolean).join('. '), `Reported ${h.bad.why.toLowerCase()} on ${h.bad.date.split('-').map(Number).slice(1).concat(+h.bad.date.slice(0, 4)).join('/')}${h.bad.by ? ` by ${h.bad.by}` : ''}. Do not use.`, 'red'))); p.id = 'badlist'; out.push(p); } }
    if (b.o) { const l = el('ol', 'order'); b.o.forEach(([t, s]) => { const li = el('li', '', t); if (s) li.append(el('small', '', s)); l.append(li); }); const kids = [l]; if (B.all && b.k !== 'road') kids.push(fact(B.all[0], B.all[1].join(', then '))); out.push(part(b.k === 'road' ? 'Our Rigs, in Order' : 'Our Rigs for a Fire or Alarm', kids, el('p', 'src', 'The officer decides. SOG 3(a) also sends the Pumper-Tender first where there are no hydrants.'), stamp(D, 'order', 'sog'))); }
    if (b.co && b.f) out.push(called(D, b));
    const s = sent(D, b, start); if (s) out.push(s); else { const c = docButtons(b.d); if (c) out.push(part('County Cards', c, stamp(D, key(b, 'fire'), key(b, 'rescue')))); }
    const st = streets(book, b); if (st.length) { const d = el('details', 'guide'), l = el('div', 'lines'), g = el('div', 'streets'); d.id = 'boxstreets'; d.append(el('summary', '', `Streets in This Box: ${st.length}`), l); st.forEach(q => g.append(el('span', '', q.t + (q.part ? ' (part)' : '')))); l.append(g, ...stamp(D, 'streets', key(b, 'lines'))); out.push(d); }
    const c = codes(D); if (c) out.push(c); return out;
  }
  return { list, get, edge, kind, water, at, split, streets, body, codes, ages, stamp, dated, old };
})();
if (typeof module !== 'undefined') module.exports = FIREBOX;
