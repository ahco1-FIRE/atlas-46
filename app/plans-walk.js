/* ATLAS Recon, starting a Walkthrough: Form 23 begins with everything already known about the address, each box saying where it came from. */
'use strict';
let walks = [];
async function walksReady() { walks = (await WALKS.all()).filter(w => Object.keys(w.v).length || w.photos.length); }
const walksAt = a => a.j >= 0 ? walks.filter(w => w.address === `${a.title}, ${a.town}`).sort((p, q) => q.changed - p.changed) : [];
function walkButton(a) { const b = el('button', '', 'Walkthrough'); b.id = 'walkhere'; b.onclick = () => startWalk(a).catch(err => { console.error(err); say('The walkthrough could not be started. This tablet may be out of space.'); }); return b; }
async function startWalk(a) {
  const old = walksAt(a).find(w => Date.now() - w.changed < 30 * 864e5); if (old) { location.href = 'walk.html#' + old.id; return; }
  const v = {}, from = {}, set = (k, t, s) => { t = String(t || '').trim(); if (t && !v[k]) { v[k] = t.slice(0, 160); from[k] = s; } }, is = k => a.here.filter(m => m.kind === k && !m.same), said = k => is(k).map(words).filter(Boolean).join('; '), f = a.facts, IR = 'Company map', TAX = 'State tax record', D = book.D;
  set('Business Address', `${a.title}, ${a.town}`, 'State address list'); if (a.signs.length === 1) { set('Business Name', a.signs[0][1], 'Public business list'); set('Phone', a.signs[0][3], 'Public business list'); }
  set('Knox Box Location', said('Knox Box'), IR); set('Alarm Panel Location', said('Fire Alarm Control Panel'), IR); set('Gas - Shutoff location', said('Gas Shutoff Valve'), IR); set('Sprinkler - FDC location', said('FDC'), IR); set('Sprinkler - Control location', said('Sprinkler Valve Room'), IR); set('Standpipe - FDC location', said('Standpipe Connection'), IR);
  if (f) { set('Facility Type', f.use, TAX); set('Exterior Construction', f.wall, TAX); set('Number Of Floors / Construction', f.stories && `${f.stories} floors`, TAX); }
  const n = f && parseFloat(f.stories), H = hoses(), spot = H.front(a.j, a.x, a.y), r = spot && H.inner(spot, n || 2); if (r && r.size) { set('Length', `About ${r.size[0]} ft`, 'Aerial outline'); set('Width', `About ${r.size[1]} ft`, 'Aerial outline'); } if (a.area) set('Area', `About ${(Math.round(a.area / 50) * 50).toLocaleString()} sq ft, one floor`, 'Aerial outline');
  if (spot) H.supply(spot.engine, spot.door, D.hydrants, { want: 3 }).forEach((q, k) => { set(`${k + 1} - Location`, [q.h.t, (q.h.addr || '').split(',')[0]].filter(Boolean).join(', '), IR); set(`${k + 1} - Distance`, `${q.hose.toLocaleString()} ft of hose`, 'Hose estimate'); if (/\d/.test(q.h.flow || '')) set(`${k + 1} - Flow at 20 psi residual`, q.h.flow, IR); });
  const OLD = { 'Knox box or alarm panel': 'Knox Box Location', Electric: 'Electric - Shutoff location', Gas: 'Gas - Shutoff location', 'Roof access': 'Roof / Attic Access', Hours: 'Hours', Exits: 'Location Of Exits', Stairs: 'Stairs (Yes / No) And Location', Roof: 'Roof Covering', 'Alarm company': 'Alarm Service', Generator: 'Generator - Shutoff location', Suppression: 'Sprinkler - Control location' }; a.plans.forEach(p => { set('Business Name', p.name, `Old preplan, ${p.date}`); p.f.forEach(([k, t]) => OLD[k] && set(OLD[k], t, `Old preplan, ${p.date}`)); });
  const w = { id: crypto.randomUUID(), address: `${a.title}, ${a.town}`, x: a.x, y: a.y, v, from, photos: [], made: Date.now(), changed: Date.now(), sent: 0 }; set('Prepared By', memory.get('atlas46-by'), ''); delete from['Prepared By']; await WALKS.put(w); location.href = 'walk.html#' + w.id;
}
/* A finished walkthrough shows on the address card of the tablet that made it. */
function walkPart(a) {
  const w = walksAt(a)[0]; if (!w || !w.sent) return null; const dl = el('dl', 'facts'); Object.entries(w.v).filter(([k]) => !w.from[k] && !['Date', 'Business Address'].includes(k)).slice(0, 40).forEach(([k, t]) => dl.append(el('dt', '', BOXES.get(k) || k), el('dd', '', t)));
  const b = el('button', 'back', 'Open the walkthrough'); b.onclick = () => { location.href = 'walk.html#' + w.id; }; return part('Walkthrough', el('p', 'src', `Done ${new Date(w.sent).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} on this tablet by ${w.v['Prepared By'] || 'an officer'}.`), dl, b);
}
