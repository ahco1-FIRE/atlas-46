/* What is known about each fire box: where it is, water, which of our rigs goes first, and the county cards. Shared by Recon and the Box Directory, so both always say the same thing. All of it comes from the company Drive. */
'use strict';
const FIREBOX = {
  /* One entry for each box number. A box can be drawn as several areas. */
  list(D) {
    const by = new Map(), info = (D.boxes && D.boxes.list) || {};
    for (const z of D.zones) { if (!by.has(z.n)) by.set(z.n, { n: z.n, k: 'fire', ...info[z.n], d: [], p: [] }); const b = by.get(z.n); b.p.push(z.p); z.d.forEach(([l, n]) => { if (!b.d.some(q => q[1] === n)) b.d.push([/rescue/i.test(l) ? 'Rescue Card' : 'Fire Card', n]); }); }
    return [...by.values()].sort((a, b) => a.n.localeCompare(b.n));
  },
  get: (D, n) => FIREBOX.list(D).find(b => b.n === n) || null,
  kind: b => b.k === 'high' ? 'High-hazard box' : b.k === 'road' ? 'Interstate 78 box' : 'Fire box',
  /* Water for the whole box, in words. The answer for one address is in Recon. */
  water(b) {
    const have = b.h ? `${b.h} hydrant${b.h > 1 ? 's' : ''} on our map${b.v ? b.v === b.h ? ', all PRIVATE' : `, ${b.v} PRIVATE` : ''}` : 'No hydrants on our map';
    if (b.w == null) return b.h == null ? null : { c: b.h ? 'part' : 'dry', t: b.h ? b.v === b.h ? 'Private hydrants' : 'Hydrants here' : 'No hydrants mapped', s: `${have}.` };
    const c = b.w >= 85 ? 'wet' : b.w >= 20 ? 'part' : 'dry'; return { c, t: c === 'wet' ? 'Hydrants in most of it' : c === 'part' ? 'Hydrants in parts of it' : b.h ? 'Few hydrants' : 'No hydrants inside', s: `${have}. About ${b.w} of every 100 addresses can be reached with 5-inch from two engines.` };
  },
  /* Everything about one box. go(name) opens another box. */
  body(D, b, go) {
    const out = [], B = D.boxes || {}, w = FIREBOX.water(b), when = (d, o) => new Date(+d.slice(0, 4), d.slice(5, 7) - 1, +d.slice(8, 10) || 1).toLocaleDateString('en-US', o);
    if (b.t || b.i) { const kids = [b.t && el('p', 'cross', b.t), b.i && el('ul', 'inbox')]; if (b.i) b.i.forEach(t => kids[1].append(el('li', '', t))); if (b.of && go) { const g = el('div', 'docs tools2'), k = el('button', '', `Inside ${b.of}`); k.onclick = () => go(b.of); g.append(k); kids.push(g); } out.push(part(b.i ? 'Places in This Box' : 'Area', kids)); }
    if (w) out.push(part('Water', fact(w.t, w.s, '', w.c === 'wet' ? 'green' : w.c === 'part' ? 'orange' : 'red')));
    if (b.o) { const l = el('ol', 'order'); b.o.forEach(([t, s]) => { const li = el('li', '', t); if (s) li.append(el('small', '', s)); l.append(li); }); const kids = [l]; if (B.all && b.k !== 'road') kids.push(fact(B.all[0], B.all[1].join(', then '))); out.push(part(b.k === 'road' ? 'Our Rigs, in Order' : 'Our Rigs for a Fire or Alarm', kids, el('p', 'src', `Company Response Order, ${when(B.order, { month: 'long', year: 'numeric' })}. SOG 3(a), January 2023, also sends Pumper-Tender 46 first where there are no hydrants. The officer decides.`))); }
    const cards = docButtons(b.d); if (cards) out.push(part('County Cards', cards, B.cards ? el('p', 'src', `Who is sent on each alarm. Fire card updated ${when(B.cards, { month: 'long', day: 'numeric', year: 'numeric' })}. Copied from IamResponding.`) : null));
    if (B.levels) out.push(FIREBOX.levels(B)); return out;
  },
  levels(B) { const d = el('details', 'guide'), l = el('div', 'lines'); d.id = 'levels'; d.append(el('summary', '', 'What Level 1, 2 and 3 Mean'), l); B.levels.forEach(([t, s]) => l.append(fact(t, s))); l.append(el('p', 'src', `${B.levelsrc}.`)); return d; },
};
if (typeof module !== 'undefined') module.exports = FIREBOX;
