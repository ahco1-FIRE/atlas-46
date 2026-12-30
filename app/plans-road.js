/* Two small screens. A highway mile marker: the way in, the last way out before it, and the turnarounds. A bad hydrant: say so once, and every hose plan stops using it. The thinking is in plans-core.js. */
'use strict';
const milesOff = n => `${Math.abs(n).toFixed(1)} mile${Math.abs(n).toFixed(1) === '1.0' ? '' : 's'}`;
/* Opens a mile marker as a spot with everything around it. */
function openMile(m) { openPoint(m.x, m.y, { coord: true, title: book.mileName(m), hw: m }); near.from.any = true; near.from.name = book.mileName(m); }
function mileParts(m) {
  const w = book.ways(m), out = [], dir = m.h.d[m.side], ex = r => r.exit ? `Exit ${r.exit}` : r.from;
  if (w.closed) {
    const [a, b] = w.on; if (a) out.push(fact(`Get on ${dir} at ${ex(a)}`, a.exit ? `From ${a.from}` : '', `${milesOff(a.away)} before this spot. It is the last way in.${b ? ` Before that: ${ex(b)}${b.exit ? `, ${b.from}` : ''}, ${milesOff(b.away)} back.` : ''}`, 'green'));
    if (w.off) out.push(fact(`Last way off before it: Exit ${w.off.exit}`, `${milesOff(w.off.away)} before this spot. Traffic can be taken off there.`));
  }
  w.turns.forEach(t => out.push(fact(`Turnaround at mile ${t.mp.toFixed(1)}`, [t.name && t.name !== 'Highway Turnaround Point' ? t.name : '', Math.abs(t.away) < .05 ? 'Right here' : `${milesOff(t.away)} ${t.away < 0 ? 'before' : 'past'} this spot`].filter(Boolean).join('. '), t.co ? `From ${companyOf(t.co)}` : 'From our IamResponding map')));
  if (m.split) { const o = book.mileSpot(m.h, m.mp, 1 - m.side), b = el('button', 'back', `Other side: ${m.h.n} ${m.h.d[1 - m.side]}`); b.id = 'otherside'; b.onclick = () => openMile(o); out.push(b); }
  out.push(el('p', 'src', `Mile markers from NJDOT.${w.closed ? ' Ramps checked on two maps, not driven. Follow the signs and dispatch.' : ''}`)); const s = part(w.closed ? 'Getting There' : 'On the Highway', out); s.id = 'mileinfo'; return s;
}
/* The mile marker for My Location, when this tablet is on a highway. Which side is only said when the position is good enough to tell. */
function mileHere(a, me) {
  if (me.far > 800) return null; const m = book.mileAt(a.x, a.y, Math.min(60, 25 + (me.far || 0))); if (!m) return null; const s = book.mileSpot(m.h, m.mp, m.side), apart = s && s.split && (o => book.meters(s.x, s.y, o.x, o.y))(book.mileSpot(m.h, m.mp, 1 - m.side)), off = me.far / 1609.344;
  /* A tenth of a mile is 528 ft. A position that is not better than that gets a range, not a number. */
  if (me.far > 80) return fact(`${m.h.n}, somewhere from mile ${Math.max(0, m.mp - off).toFixed(1)} to ${(m.mp + off).toFixed(1)}`, 'Read the closest sign on the road.', '', 'orange');
  return fact(`${m.h.n}${apart && me.far < apart / 2 ? ' ' + m.h.d[m.side] : ''}, mile ${m.mp.toFixed(1)}`, apart && me.far >= apart / 2 ? 'Closest mile marker. The position is not good enough to say which side.' : 'Closest mile marker', '', 'green');
}

/* ---- a bad hydrant ---- */
const badWords = h => `Reported ${h.bad.why.toLowerCase()} on ${nice(h.bad.date)}${h.bad.by ? ` by ${h.bad.by}` : ''}.${h.bad.note ? ` ${h.bad.note}` : ''}${h.bad.checked ? ' Checked.' : ''}`;
/* Goes under a hydrant that is open on the screen. done opens the last screen again. */
function badPart(h, done) {
  if (h.bad) {
    const b = el('button', 'back', 'Back in Service'); b.id = 'hydok'; let sure = 0;
    b.onclick = async () => { if (!sure++) { b.textContent = 'Tap again: this hydrant works'; return; } b.disabled = true; try { await ATLAS.pins.add({ ...book.badPin(h, ''), by: memory.get('atlas46-by') || '' }); await pins(); done(); say('Back in service. Other tablets follow on Wi-Fi.'); } catch (err) { b.disabled = false; sure = 0; b.textContent = 'Back in Service'; say('NOT saved. Tap it again.'); console.error(err); } };
    return [fact('DO NOT USE', badWords(h), 'Left out of every hose plan.', 'red'), b];
  }
  if (!h.ok) return []; const b = el('button', 'back', 'Report a Bad Hydrant'); b.id = 'hydbad'; b.onclick = () => badForm(h, done); return [b];
}
function badForm(h, done) {
  let why = ''; const g = el('div', 'chips'), note = el('textarea'), who = el('input'), save = el('button', 'pick', 'Save'), no = el('button', 'back', 'Cancel'); g.id = 'badwhy'; note.id = 'badnote'; note.rows = 2; note.maxLength = 200; note.placeholder = 'Only if it helps'; note.setAttribute('aria-label', 'Note'); who.id = 'badwho'; who.maxLength = 60; who.autocomplete = 'off'; who.value = memory.get('atlas46-by') || ''; who.setAttribute('aria-label', 'Your name'); save.id = 'badsave'; save.disabled = true; no.id = 'badno'; no.onclick = done;
  book.WHY.forEach(k => { const b = el('button', '', k); b.dataset.why = k; b.setAttribute('aria-pressed', false); b.onclick = () => { why = k; [...g.children].forEach(x => x.setAttribute('aria-pressed', x === b)); save.disabled = false; }; g.append(b); });
  save.onclick = async () => { save.disabled = true; memory.set('atlas46-by', who.value.trim()); try { await ATLAS.pins.add({ ...book.badPin(h, why, note.value.trim()), by: who.value.trim() }); await pins(); done(); say('Saved. Hose plans on this tablet skip it now. Other tablets follow on Wi-Fi.'); } catch (err) { save.disabled = false; say(/quota|full/i.test(err.name + err.message) ? 'NOT saved. This tablet is out of space. Clear some space, then tap Save again.' : 'NOT saved. Tap Save again.'); console.error(err); } };
  card([head('Report a Bad Hydrant', [h.t && `Hydrant ${h.t}`, (h.addr || '').split(',')[0]].filter(Boolean).join(', ')), part('What is wrong?', g), part('Note', note), part('Your name', who), save, no]); map.keep([h]); map.pin({ x: h.x, y: h.y });
}
