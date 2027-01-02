/* ATLAS Reports. Everything is saved on the tablet as it is entered. Photos upload as they are taken.
   The finished report (Field notes.pdf) is rebuilt and sent again whenever the report changes. */
'use strict';
const $ = id => document.getElementById(id);
const make = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const LABELS = ['Side A', 'Side B', 'Side C', 'Side D', 'Inside', 'Vehicle', 'Other'];
const KEEP_DAYS = 7, EXPIRE_DAYS = 60;
const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/* ---- storage ---- */
/* If the tablet shuts the storage to save memory, it is opened again by itself. */
let opening = null; const open = () => opening ||= new Promise((ok, no) => {
  const r = indexedDB.open('atlas46-reports', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('reports', { keyPath: 'id' }); r.result.createObjectStore('photos'); };
  r.onsuccess = () => { r.result.onclose = () => { opening = null; }; ok(r.result); }; r.onerror = () => { opening = null; no(r.error); };
});
async function db(store, mode, work) {
  const go = async () => (await open()).transaction(store, mode, { durability: 'strict' });
  const t = await go().catch(err => { if (err.name !== 'InvalidStateError') throw err; opening = null; return go(); }), q = work(t.objectStore(store));
  return new Promise((ok, no) => { t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('Storage failed')); });
}
const FIELDS = ['address', 'cad', 'number', 'by', 'writer', 'poc', 'pocphone'];
/* Notes started from a Recon address and left untouched count as empty, so a stray tap never sends anything. */
const hasAny = r => !!(r.items.length || r.number || r.cad || r.address && r.address !== r.recon || r.by || r.writer || r.poc || r.pocphone || Object.keys(r.form || {}).length || (r.types || []).length || (r.crew || []).length || Object.keys(r.answers || {}).length);
const keep = r => db('reports', 'readwrite', s => s.put(r));

const called = r => r.number ? r.number : r.cad ? 'CAD ' + r.cad : r.address || '(no number yet)';
let report = null;
/* Every change is saved at once. "dirty" means the finished report still has to be rebuilt. */
/* A save belongs to the report it started in, even if the officer has gone back to the list or opened another one since. */
async function change(work, target = report) {
  if (!target) return; const live = report && report.id === target.id, touch = q => { work(q); q.changed = Date.now(); q.dirty = true; };
  try { if (live) { touch(report); await keep(report); } else await db('reports', 'readwrite', s => { const q = s.get(target.id); q.onsuccess = () => { if (q.result) { touch(q.result); s.put(q.result); } }; }); } catch { $('state').textContent = 'NOT saved. The tablet may be full.'; throw new Error('not saved'); }
  later(); 
}
let timer; const later = () => { clearTimeout(timer); timer = setTimeout(finishAll, 20000); };

const folderOf = r => {
  const d = new Date(r.started), two = n => String(n).padStart(2, '0');
  const tidy = (x, n) => (x || '').replace(/[^\w .,()-]/g, '-').trim().slice(0, n), no = tidy(r.number, 24) ? 'AHCO ' + tidy(r.number, 24) : tidy(r.cad, 24) ? 'CAD ' + tidy(r.cad, 24) : 'NO NUMBER';
  /* Date first, so the folders in Drive line up in order. The code at the end is the report ID printed on every page. */
  return { id: r.id, name: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${[no, tidy(r.address, 44)].filter(Boolean).join(', ')} (${reportNo(r)})` };
};

/* ---- the finished report ---- */
/* The PDF's built-in lettering has no curly quotes or emoji. Swap what has an equal, mark what does not. */
const plain = s => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[^\n\x20-\x7e\xa0-\xff]/gu, '?');
/* A member left off the report gets no credit for the call, so the finished report says it plainly, at the top. Nothing on the screen gets in the way. */
function crewGaps(r) {
  const crew = r.crew || [], loose = crew.filter(c => !c.unit).length, last = who => (who || '').toLowerCase().split(/[\s,.]+/).filter(w => /^[a-z\u00c0-\u024f'\u2019-]{2,}$/.test(w) && !/^(jr|sr|ii|iii|iv)$/.test(w)).pop();
  if (!crew.length) return ['Attendance: nobody is listed yet.'];
  const off = who => last(who) && !crew.some(c => c.who.toLowerCase().split(/[\s,]+/).includes(last(who)));
  const both = last(r.writer) && last(r.writer) === last(r.by);
  return [loose && `Attendance: ${loose} ${loose === 1 ? 'person needs' : 'people need'} a unit or Station 46.`,
    off(r.by) && `Attendance: add ${r.by} (${both ? 'officer in charge and writer' : 'officer in charge'}) if on the call.`,
    off(r.writer) && !both && `Attendance: add ${r.writer} (writer) if on the call.`].filter(Boolean);
}
const where = i => i.lat == null ? 'No GPS position. Location typed by the officer.' : `${i.lat.toFixed(6)}, ${i.lon.toFixed(6)}  (within about ${Math.round(i.acc * 3.281)} ft)`;
const mapLink = i => `https://www.google.com/maps/search/?api=1&query=${i.lat.toFixed(6)},${i.lon.toFixed(6)}`;
const reportNo = r => r.id.slice(0, 8).toUpperCase();
/* Page one is for whoever files the RMS report: which call, what is missing, what happened, who came. Notes and pictures follow. The last lines say which tablet it came from. */
async function buildPdf(r) {
  const me = await ATLAS.profile(), doc = new jspdf.jsPDF({ unit: 'pt', format: 'letter' }), L = 54, W = 504, END = 718, IN = L + 132; let y = 54;
  const font = (size, bold, gray = 0) => { doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size); doc.setTextColor(gray); };
  const cut = (text, size, bold, w) => { font(size, bold); return doc.splitTextToSize(plain(String(text)), w); };
  const room = h => { if (y + h > END) { doc.addPage(); y = 54; } };
  const rule = (gray = 170, thick = 0.6) => { doc.setDrawColor(gray).setLineWidth(thick).line(L, y, L + W, y); };
  const write = (text, size = 11, bold = false, gray = 0) => { for (const line of cut(text, size, bold, W)) { room(size * 1.35); font(size, bold, gray); y += size; doc.text(line, L, y); y += size * 0.35; } };
  /* A heading always stays with at least the first lines under it. */
  const head = (text, side) => { room(66); y += 14; font(13, true); y += 12; doc.text(plain(text), L, y); if (side) { font(10, false, 80); doc.text(plain(side), L + W, y, { align: 'right' }); } y += 5; rule(60, 1); y += 6; };
  const row = (label, value) => {
    const names = cut(label, 9.5, true, 122), lines = cut(value, 11, false, W - 137); room(Math.min(lines.length, 3) * 14.5 + 4); const top = y;
    font(9.5, true, 80); names.forEach((t, n) => doc.text(t, L, top + 11 + n * 12));
    let under = top + names.length * 12; for (const t of lines) { if (y + 14.5 > END) { doc.addPage(); y = 54; under = 0; } font(11); y += 11; doc.text(t, IN, y); y += 3.5; }
    y = Math.max(y, under) + 4;
  };
  const table = (sizes, titles, list) => {
    const at = sizes.map((_, n) => L + sizes.slice(0, n).reduce((a, b) => a + b, 0));
    const line = (cells, bold) => { const parts = cells.map((t, n) => cut(t, bold ? 9.5 : 11, bold, sizes[n] - 8)), h = Math.max(...parts.map(t => t.length)) * 13 + 5; if (y + h > END) { doc.addPage(); y = 54; if (!bold) line(titles, true); } font(bold ? 9.5 : 11, bold, bold ? 80 : 0); parts.forEach((t, n) => t.forEach((k, m) => doc.text(k, at[n], y + 11 + m * 13))); y += h; rule(bold ? 120 : 205, 0.5); y += 1; };
    line(titles, true); list.forEach(c => line(c, false)); y += 5;
  };
  const pin = i => { room(30); write(where(i), 11); font(11); doc.setTextColor(0, 70, 170); doc.textWithLink('Open in Google Maps', L, y + 11, { url: mapLink(i) }); doc.setTextColor(0); y += 16; };
  const types = r.types || [], a = r.answers || {}, asks = QUESTIONS.build(r), crew = [...(r.crew || [])].sort((x, z) => byLine(x.who, z.who)), signed = r.writer || 'not given';
  doc.setProperties({ title: `ATLAS 46 field notes ${called(r)}`, author: plain(r.writer || ''), creator: `ATLAS 46 ${me.version || ''}, ${plain(me.name || 'tablet')} ${me.id}` });

  font(10, true, 80); doc.text('ANNANDALE HOSE COMPANY NO. 1', L, y + 8); font(10, false, 80); doc.text(`Report ID ${reportNo(r)}`, L + W, y + 8, { align: 'right' }); y += 18;
  write(r.address || 'Address not given', 20, true);
  if (types.length) write(types.map(p => QUESTIONS.said(r, p) || QUESTIONS.last(p)).join(', '), 13);
  /* The notice comes before anything else a reader could take as fact. */
  y += 8; doc.setDrawColor(0).setLineWidth(1.8).rect(L, y, W, 62); font(17, true); doc.text('FIELD NOTES ONLY. NOT AN OFFICIAL REPORT.', L + W / 2, y + 25, { align: 'center' });
  font(10.5); doc.text(['These are working notes. They do not serve in any form as an official report.', 'The official report is the one filed in the RMS.'], L + W / 2, y + 41, { align: 'center', lineHeightFactor: 1.25 }); y += 76;
  /* Two columns of facts, side by side. */
  const facts = [['CAD #', r.cad || 'not entered'], ['AHCO Call #', r.number || 'not entered'], ['Officer in charge of report', r.by || 'not given'], ['Report written by', signed], ['Point of contact', [r.poc, r.pocphone].filter(Boolean).join(', ') || 'not given'], ['Date started', day(r.started)], ['Signed', inked(r) ? `${r.signed.who}, ${r.signed.on}` : 'NOT SIGNED']];
  for (let n = 0; n < facts.length; n += 2) {
    const two = facts.slice(n, n + 2).map(([k, v]) => [k, cut(v, 12, true, W / 2 - 14)]);
    two.forEach(([k, v], c) => { const x = L + c * W / 2; font(9.5, false, 80); doc.text(k, x, y + 9); font(12, true); v.forEach((t, m) => doc.text(t, x, y + 23 + m * 14)); });
    y += 18 + Math.max(...two.map(t => t[1].length)) * 14;
  }
  rule();

  const left = asks.filter(q => q.need && !QUESTIONS.answered(r, q)).map(q => q.goes); if (types.some(p => p[1] === 'Medical Support')) left.unshift('Medical Incident Type'); if (!types.length) left.unshift('Incident Primary Type'); if (!r.address) left.unshift('Location');
  const gaps = crewGaps(r);
  /* A short list with boxes to tick by hand. */
  if (gaps.length || left.length) { head('To finish in the RMS'); y += 1; for (const t of [...gaps, left.length && `Fill in: ${left.join(', ')}`].filter(Boolean)) { const lines = cut(t, 11, false, W - 20); room(lines.length * 14.5 + 5); doc.setDrawColor(60).setLineWidth(0.9).rect(L + 1, y + 2.5, 9, 9); font(11); lines.forEach((k, n) => doc.text(k, L + 20, y + 11 + n * 14.5)); y += lines.length * 14.5 + 4; } }

  const show = q => {
    const v = a[q.id];
    if (q.kind === 'vehicles') return v.forEach((c, n) => { room(48); y += n ? 5 : 0; write(`Vehicle ${n + 1}${c.color || c.make ? ': ' + [c.color, c.make].filter(Boolean).join(' ') : ''}`, 11.5, true); y += 3; for (const [k, t] of CARBOX) if (c[k] && !(k === 'color' || k === 'make' || k === 'state' && c.plate)) row(t, k === 'plate' && c.state ? `${c.plate} (${c.state})` : c[k]); });
    if (q.long) { room(46); y += 2; write(q.goes, 9.5, true, 80); y += 2; write(v, 11); y += 6; return; }
    row(q.goes, Array.isArray(v) ? v.join('\n') : v);
  };
  const main = asks.filter(q => !q.group && QUESTIONS.answered(r, q)).sort((x, z) => (x.id !== 'actions') - (z.id !== 'actions'));
  if (types.length || main.length) {
    head('The call');
    types.forEach((p, n) => { row(n ? 'Incident Other Type' : 'Incident Primary Type', p[1] === 'Medical Support' ? 'Medical Support (pick the exact type in the RMS)' : QUESTIONS.name(p)); const w = QUESTIONS.said(r, p); if (w) row('Cause', w); });
    main.forEach(show);
  }
  /* What happened comes right after the call itself. The other optional parts follow in screen order. */
  const groups = [...new Set(asks.map(q => q.group))].filter(Boolean).map(g => [g, asks.filter(q => q.group === g && QUESTIONS.answered(r, q))]).filter(g => g[1].length).sort((x, z) => (x[0] !== 'What happened') - (z[0] !== 'What happened'));
  for (const [g, list] of groups) { head(g); list.forEach(show); }

  if (crew.length) {
    head('Attendance log', people(crew.length));
    table([80, 264, 160], ['Line #', 'Name', 'Apparatus'], crew.map(c => { const [line, name] = lineOf(c.who); return [line || '-', name, c.unit || 'NOT ASSIGNED YET']; }));
    write(UNITS.filter(u => onUnit(r, u).length).map(u => `${u}: ${onUnit(r, u).length}`).join('     '), 10, true);
    if (onUnit(r, STATION).length) write('Station 46 means at the firehouse, not on an apparatus. It is 46FIRE in the RMS.', 9.5, false, 80);
  }
  const of = kind => r.items.filter(i => i.kind === kind), notes = of('note'), places = of('place'), photos = of('photo');
  if (notes.length) { head('Notes'); for (const i of notes) { room(34); write(`Note ${i.no}${i.by && i.by !== r.writer ? ` (${i.by})` : ''}`, 9.5, true, 80); y += 1; write(i.text, 11); y += 7; } }
  if (places.length) { head('Locations'); for (const i of places) { room(48); write(`Location ${i.no}: ${i.text || 'no description'}`, 11, true); if (i.lat != null) pin(i); else write(where(i), 11); y += 7; } }
  room(80); head('Where these notes came from');
  row('Tablet', `${me.name || 'Not linked to Drive yet'}, ID ${me.id}${me.device ? ` (${me.device})` : ''}`); row('Report ID', `${reportNo(r)}, last changed ${day(r.changed)}, ATLAS 46${me.version ? ' version ' + me.version : ''}`);

  /* RMS copy sheet: the same answers in the order of the RMS report itself, box by box, so whoever files it goes straight down the page. Section and box names are from the company's own NERIS report. */
  if (types.length || main.length || groups.length || crew.length) {
    doc.addPage(); y = 54; write('RMS copy sheet', 18, true); write('Same order and box names as the NERIS report in the RMS. Dispatch fills in the times. Boxes with no answer are listed under "Blank".', 9.5, false, 80); y += 2;
    const word = id => { const v = a[id]; return v == null || v === '' || Array.isArray(v) && !v.length ? '' : Array.isArray(v) ? v.join('\n') : String(v); }, blank = [], box = (label, v) => v ? row(label, v) : blank.push(label), flush = () => { if (blank.length) row('Blank', blank.splice(0).join(', ')); }, sec = title => { flush(); head(title); }, none = v => /^(Cancelled|Staged \/ Standby|No Incident Found)$/.test(v), acts = a.actions || [];
    const official = p => p[1] === 'Medical Support' ? 'Medical: pick the exact type' : QUESTIONS.name(p), part = (title, list) => { if (list.some(x => x[1] || x[2])) { sec(title); list.forEach(x => box(x[0], x[1])); } };
    sec('INCIDENT INFO'); box('People Present', word('people')); box('Displacement Count', word('displaced')); box('Incident Primary Type', types[0] && official(types[0])); if (types.length > 1) box('Incident Other Types', types.slice(1).map(official).join('\n')); box('Non-FD Aids', word('nonfd'));
    box('Action / No Action', acts.length ? acts.every(none) ? 'No Action' : 'Action' : ''); box(acts.length && acts.every(none) ? 'No Action reason' : 'Actions', acts.join('\n')); box('Impediment Narrative', word('impede')); box('Outcome Narrative', word('outcome'));
    sec('MUTUAL AID INFO'); if (a.aid && a.aid !== 'None') { box('Name of Department', [word('aiddept'), word('aidother')].filter(Boolean).join('\n')); box('Aid Type', word('aidtype')); box('Aid Direction', a.aid); } else box('Mutual aid', a.aid ? 'None' : '');
    sec('LOCATION INFO'); box('Location', r.address); box('In Use', word('inuse')); box('Intended', word('intended')); box('Use Type', word('use')); if (a.vacancy) box('Vacancy Cause', word('vacancy'));
    const from = ids => asks.filter(q => ids.includes(q.id)).map(q => [q.goes, word(q.id), q.need]);
    part('FIRE INFO', from(['arrival', 'spread', 'damage', 'floor', 'room', 'causein', 'causeout', 'acres', 'water', 'invest']));
    part('ALARM AND SUPPRESSION INFO', from(['smoke', 'smoketype', 'smokeworks', 'smokeop', 'firealarm', 'firealarmtype', 'firealarmop', 'otheralarm', 'sprinkler', 'sprinklertype', 'sprinklerop', 'cooking']));
    sec('UNIT RESPONSE INFO'); if (crew.length) for (const u of [...UNITS, '']) { const on = crew.filter(c => c.unit === u).map(c => c.who); if (on.length) row(u === STATION ? '46FIRE' : u || 'No unit yet', on.join('\n')); } else box('Units and people', '');
    if (r.poc || r.pocphone) { sec('PARTY(S) SECTION'); box('Name', r.poc); box('Phone #', r.pocphone); }
    if ((a.vehicles || []).length) { sec('VEHICLE INFO'); a.vehicles.forEach(c => { box('Plate #', c.plate); box('State', c.state); box('Description', [c.color, c.make, c.type].filter(Boolean).join(' ')); }); }
    part('CASUALTY RESCUE INFO', [['Casualty / Rescue', word('hurt')]]);
    part('HAZSIT INFO', from(['evacuated', 'disposition'])); part('CHEMICALS INFO', from(['released', 'chemical', 'amount', 'into', 'relcause']));
    flush(); if (photos.length) { doc.addPage(); y = 54; }
  }

  /* Pictures last, two across, each with its label, note and position under it. */
  const PW = 244, PH = 214;
  for (let n = 0; n < photos.length; n += 2) {
    const pair = [];
    for (const i of photos.slice(n, n + 2)) {
      const c = { i, text: [...cut(`Photo ${i.no}${i.label ? `: ${i.label}` : ''}`, 10.5, true, PW)], note: i.text ? cut(i.text, 10.5, false, PW) : [], spot: i.lat != null ? cut(where(i), 9.5, false, PW) : [], w: PW, h: 40 };
      try { const v = await pictureOf(i), s = Math.min(PW / v.width, PH / v.height); c.w = v.width * s; c.h = v.height * s; c.img = squeeze(v, Math.min(7e5, 15e6 / photos.length)); }
      catch { c.note = [...cut('This picture could not be shown here. The original is in the case folder.', 10.5, false, PW), ...c.note]; }
      /* A very long note would not fit beside its picture, so the rest goes underneath at full width. */
      c.rest = c.note.length > 8; if (c.rest) c.note = [];
      c.all = c.h + 18 + c.text.length * 13 + c.note.length * 13 + (c.spot.length ? c.spot.length * 12 + 14 : 0); pair.push(c);
    }
    const tall = Math.max(...pair.map(c => c.all)); room(tall + (n ? 0 : 40)); if (!n) head('Photos', `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}. Full-size copies are in this report's Drive folder.`);
    const top = y;
    pair.forEach((c, at) => {
      const x = L + at * (W - PW); let d = top + 2; if (c.img) doc.addImage(c.img, 'JPEG', x, d, c.w, c.h, undefined, 'FAST'); d += c.h + 13;
      font(10.5, true); c.text.forEach(t => { doc.text(t, x, d); d += 13; }); font(10.5); c.note.forEach(t => { doc.text(t, x, d); d += 13; });
      if (c.spot.length) { font(9.5, false, 80); c.spot.forEach(t => { doc.text(t, x, d); d += 12; }); doc.setTextColor(0, 70, 170); doc.textWithLink('Open in Google Maps', x, d, { url: mapLink(c.i) }); doc.setTextColor(0); }
    });
    y = top + tall + 10; for (const c of pair) if (c.rest) { write(`Photo ${c.i.no} note`, 9.5, true, 80); write(c.i.text, 11); y += 8; }
  }

  const n = doc.getNumberOfPages(), foot = plain([r.number ? 'AHCO ' + r.number : r.cad ? 'CAD ' + r.cad : 'No call number', r.address].filter(Boolean).join('   '));
  for (let p = 1; p <= n; p++) { doc.setPage(p); y = 744; rule(); font(8.5, true); doc.text('FIELD NOTES ONLY. NOT AN OFFICIAL REPORT.', L + W / 2, 738, { align: 'center' }); font(8.5, false, 80); doc.text(doc.splitTextToSize(foot, 250)[0], L, 756); doc.text(plain(`${(me.name || 'Tablet').slice(0, 30)} ${me.id}   Report ${reportNo(r)}   Page ${p} of ${n}`), L + W, 756, { align: 'right' }); }
  return doc.output('arraybuffer');
}

/* Rebuild and queue every report that changed. Runs shortly after a change, on Done, and when the app opens, so a crash cannot leave one behind. */
let busy = null;
/* What the report log in the company Drive shows for this report. */
/* A signature covers the notes as they were at that moment. Any change after it, and they are not signed any more. */
const inked = r => !!(r.signed && r.signed.at === r.changed);
const logOf = (r, me) => { const d = new Date(r.started), two = n => String(n).padStart(2, '0'); return { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, number: r.number, cad: r.cad, address: r.address, type: (r.types || []).map(p => { const w = QUESTIONS.said(r, p); return w ? `${w} (${QUESTIONS.last(p)})` : QUESTIONS.last(p); }).join(', '), by: r.by, writer: r.writer || '', people: (r.crew || []).length, photos: r.items.filter(i => i.kind === 'photo').length, tablet: me.id, sum: String(r.changed), crew: (r.crew || []).map(c => ({ who: c.who, unit: c.unit })), quick: !!r.quick, form: r.form || null }; };
function finishAll() { return busy = (busy || Promise.resolve()).catch(() => {}).then(async () => {
  const me = await ATLAS.profile();
  /* One report that will not finish never holds up the others. It is tried again by itself. */
  let missed = false; for (const stored of await db('reports', 'readonly', s => s.getAll())) try {
    if (!stored.dirty || !hasAny(stored)) continue;
    if (!stored.private) for (const i of stored.items) if (i.wait) await sendPhoto(stored, i);
    const at = stored.changed, bytes = stored.private || stored.quick ? null : await buildPdf(stored), marked = [];
    if (!stored.private) for (const i of stored.items) if (i.redraw) marked.push([i, await markedCopy(i)]);
    /* Building takes a moment. If the report was made private meanwhile, nothing may go. */
    const now = await db('reports', 'readonly', s => s.get(stored.id)); if (!now) continue;
    if (!now.private && !stored.private) {
      for (const [i, copy] of marked) await ATLAS.queue({ id: i.markId, app: 'Report', by: stored.by, title: `Photo ${i.no} with drawing, report ${called(stored)}`, folder: folderOf(stored), replace: true, files: [{ name: `Photo ${i.no} marked.jpg`, mime: 'image/jpeg', bytes: copy }] });
      await ATLAS.queue({ id: stored.id, app: 'Report', by: stored.by, title: `Report ${called(stored)}`, folder: folderOf(stored), replace: true, log: logOf(stored, me), files: bytes ? [{ name: 'Field notes.pdf', mime: 'application/pdf', bytes }] : [] });
    }
    /* Mark it done only if nothing changed meanwhile. One transaction, so a change cannot slip in between. */
    await db('reports', 'readwrite', s => { const q = s.get(stored.id); q.onsuccess = () => { const now = q.result; if (now && now.changed === at) { now.dirty = false; if (!now.private) { now.sent = now.logged = true; now.items.forEach(i => { delete i.redraw; }); } s.put(now); if (report && report.id === now.id) { report.dirty = false; report.sent = now.sent; report.items = now.items; } } }; });
  } catch (err) { missed = true; console.error(err); }
  if (missed) { clearTimeout(timer); timer = setTimeout(finishAll, 3e5); }
  await state();
}); }
/* A photo is marked "wait" from the moment it is saved until it is in line for Drive, so closing the app in between never leaves one behind. */
async function sendPhoto(r, i) {
  await queuePhoto(r, i); delete i.wait;
  await db('reports', 'readwrite', s => { const q = s.get(r.id); q.onsuccess = () => { const k = q.result && q.result.items.find(x => x.id === i.id); if (k) { delete k.wait; s.put(q.result); } }; });
  if (report && report.id === r.id) { const k = report.items.find(x => x.id === i.id); if (k) delete k.wait; }
}
async function queuePhoto(r, i) {
  const bytes = await db('photos', 'readonly', s => s.get(i.id)); if (!bytes) return; /* taken off the report meanwhile */
  await ATLAS.queue({ id: i.id, app: 'Report', by: r.by, title: `Photo ${i.no}, report ${called(r)}`, folder: folderOf(r), files: [{ name: `Photo ${i.no}.${i.ext || (i.mime || 'image/jpeg').split('/')[1].replace('jpeg', 'jpg')}`, mime: i.mime, bytes }] });
}
/* ---- drawings. Kept as lines beside the photo, so the original is never touched. Places are fractions of the picture, so they fit any size. ---- */
function paintMarks(g, w, h, marks) {
  const fat = Math.max(w, h) * 0.007; g.lineCap = g.lineJoin = 'round';
  for (const [color, wide] of [['#fff', fat * 1.9], ['#e3121b', fat]]) for (const m of marks || []) {
    const p = m.p.map(([x, y]) => [x * w, y * h]); g.strokeStyle = color; g.lineWidth = wide; g.beginPath(); g.moveTo(...p[0]);
    if (m.t === 'arrow') { const a = p[0], b = p[p.length - 1], turn = Math.atan2(b[1] - a[1], b[0] - a[0]), len = Math.min(fat * 7, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.6); g.lineTo(...b); for (const s of [-0.5, 0.5]) { g.moveTo(...b); g.lineTo(b[0] - len * Math.cos(turn + s), b[1] - len * Math.sin(turn + s)); } }
    else { p.slice(1).forEach(q => g.lineTo(...q)); if (p.length === 1) g.lineTo(p[0][0] + 0.1, p[0][1]); }
    g.stroke();
  }
}
/* The photo at a sensible size, with its drawing on top. */
async function pictureOf(i, most = 1600) {
  const pic = await createImageBitmap(new Blob([await db('photos', 'readonly', s => s.get(i.id))], { type: i.mime }));
  try {
    const k = Math.min(1, most / Math.max(pic.width, pic.height)), v = document.createElement('canvas'); v.width = Math.round(pic.width * k); v.height = Math.round(pic.height * k);
    const g = v.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, v.width, v.height); g.drawImage(pic, 0, 0, v.width, v.height); paintMarks(g, v.width, v.height, i.marks); return v;
  } finally { pic.close(); }
}
/* Google takes nothing over 50 MB, and an email holds about 20. The more pictures in a report, the smaller each one is in the PDF. The full-size photos go to Drive on their own. */
function squeeze(v, most) {
  let out = v.toDataURL('image/jpeg', 0.8);
  for (const [side, q] of [[1300, 0.75], [1000, 0.72], [800, 0.68], [640, 0.6], [480, 0.55], [340, 0.5]]) { if (out.length * 0.75 <= most) break; const k = Math.min(1, side / Math.max(v.width, v.height)), c = document.createElement('canvas'); c.width = Math.round(v.width * k); c.height = Math.round(v.height * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); out = c.toDataURL('image/jpeg', q); c.width = 0; }
  return out;
}
const markedCopy = async i => (await new Promise(async ok => (await pictureOf(i, 2400)).toBlob(ok, 'image/jpeg', 0.88))).arrayBuffer();

/* Reports made before the log existed are sent once more, so they get their line too. */
async function catchUp() {
  await db('reports', 'readwrite', s => { const q = s.getAll(); q.onsuccess = () => q.result.forEach(r => { if (r.sent && !r.logged && !r.private && !r.dirty) { r.dirty = true; s.put(r); if (report && report.id === r.id) report.dirty = true; } }); });
}
async function tidy() {
  const waiting = new Set((await ATLAS.status()).list.map(e => e.folder && e.folder.id));
  for (const r of await db('reports', 'readonly', s => s.getAll())) {
    /* With a call number: 7 days. Without one: 60, so there is time to add it. Private ones are never cleared, because no other copy exists. */
    if (r.private || r.dirty || waiting.has(r.id) || Date.now() - r.changed < (r.number || r.cad ? KEEP_DAYS : EXPIRE_DAYS) * 864e5) continue;
    for (const i of r.items) if (i.kind === 'photo') await dropPhoto(i.id);
    await db('reports', 'readwrite', s => s.delete(r.id));
  }
}

/* ---- proof of delivery. "Confirmed" is only ever said after Drive read its copy back and it matched what is on the tablet. ---- */
const clock = t => { const d = new Date(t), at = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? at : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${at}`; };
let told = null, toastTimer;
function toast(t) { clearTimeout(toastTimer); $('toast').textContent = t; $('toast').hidden = false; toastTimer = setTimeout(() => { $('toast').hidden = true; }, 7000); }
/* A message pops up on whatever screen is open when a report or an email gets through. */
const handed = (how, t) => how === 'officer' ? [`Submitted ${t}. ${report.by || 'The officer in charge'} was sent the link.`, 'good'] : how === 'captain' ? [`Submitted ${t}. The Captain was sent the link.`, 'good'] : how === 'same' ? [`Submitted ${t}. Nothing had changed, so nobody was emailed again.`, 'good'] : how === 'loose' ? [`Saved for the record ${t}, but these notes have no address or call number, so no officer was told. Add one and submit again.`, 'wait'] : [`Saved for the record ${t}. The email to the officer did NOT go. Tell them yourself.`, 'wait'];
const papers = (r, at, how) => ((r.crew || []).length ? wrote(r.form) ? 'Attendance and run report: ' : 'Attendance: ' : 'Run report: ') + (how === 'none' ? `NOT printed. Station ${at} has no printer set. Tell an administrator.` : how === 'failed' ? `NOT printed at Station ${at}. Submit again.` : how === 'done' ? `sent to the printer at Station ${at}.` : how === 'old' ? `not confirmed. Look for it at Station ${at}.` : how === 'waiting' ? `sent to Station ${at}. Printing now.` : how === 'asleep' ? `NOT printed yet. The Station ${at} computer is off or has no internet. It prints when that computer is back on.` : `sent to the Station ${at} printer.`);
/* The members who were emailed the attendance. */
const copied = t => t && t.later ? `Everybody on the call gets one email, about ${t.minutes} minutes after the last sheet is in.${(t.missing || []).length ? ` No company email for ${t.missing.join(', ')}.` : ''}` : !t || t.off ? '' : t.failed ? 'The members on the attendance were NOT emailed their copies.' : (t.sent ? `${t.sent} member${t.sent === 1 ? '' : 's'} emailed a copy of the attendance.` : '') + ((t.missing || []).length ? ` No company email for ${t.missing.join(', ')}.` : '');
function announce(all, proof, waiting) {
  const now = new Map([...proof].map(([id, v]) => [id, [v.report || 0, (v.mails || []).length]]));
  if (told) for (const r of all) {
    const [a, m] = now.get(r.id) || [0, 0], [b, k] = told.get(r.id) || [0, 0], name = r.number ? 'Call ' + r.number : r.address || called(r);
    if (m > k) { const l = (proof.get(r.id).mails || []).slice(-1)[0]; toast(l.to === 'submit' ? `${name}: submitted.${Object.keys(l.paper || {}).map(at => ' ' + papers(r, at, l.paper[at])).join('')}` : `${name}: email sent.`); } else if (a > b && !r.dirty && !waiting(r.id)) toast(`${name}: report is in the company Drive.`); else if (a > b) now.set(r.id, [b, m]); /* parts are still going, so say it when the last one lands */
  }
  told = now;
}
let pressed = false; const callable = r => /[a-z0-9]{2}/i.test(r.number + r.cad) || (r.address || '').trim().length > 3;
function drawReceipts(s, got, open) {
  $('drivebox').hidden = !!report.private; const r = report; drawPresses(); const rows = [], row = (text, kind) => { const li = make('li', text); li.dataset.state = kind; rows.push(li); }, mine = s.list.filter(e => e.folder && e.folder.id === r.id), late = mine.filter(e => !e.mail);
  if (!s.tablet) row('This tablet is not linked to Drive yet. The report is saved here.', 'wait');
  else if (open && (r.dirty || late.length)) row(s.sending ? 'Sending now.' : s.problem && s.problem.why !== 'net' ? `Not sent yet. ${s.problem.message} It keeps trying.` : navigator.onLine === false || s.problem ? 'No internet. Saved on this tablet. It sends by itself on Wi-Fi.' : 'Changed since it was last sent. It sends by itself in a few seconds.', 'wait');
  else if (got && got.report) { const p = r.items.filter(i => i.kind === 'photo').length; row(`Report${p ? ` and ${p} photo${p === 1 ? '' : 's'}` : ''} in the company Drive. Confirmed ${clock(got.report)}.`, 'good'); }
  else if (r.sent) row('In the company Drive.', 'good');
  const who = m => (roster.find(x => x[2] === m) || [, m])[1];
  for (const e of mine) if (e.mail === 'submit') row(s.sending ? 'Submitting now.' : 'Submit: waiting for internet. It goes out by itself.', 'wait'); else if (e.mail) row(`Email to ${who(e.mail)}: waiting. It goes out by itself on Wi-Fi.`, 'wait');
  const all = got && got.mails || [], last = all.filter(m => m.to === 'submit').slice(-1)[0], word = new Map(), copy = all.filter(m => m.told).slice(-1)[0]; for (const m of all) for (const at of Object.keys(m.paper || {})) word.set(at, m); /* only the newest word on each printer */
  if (last) { row(...handed(last.how, clock(last.time))); }
  for (const [at, m] of [...word].sort()) { const how = m.paper[at], t = papers(r, at, /^(waiting|asleep)$/.test(how) && Date.now() - m.time > 6 * 36e5 ? 'old' : how); /* after six hours nobody asks any more */ row(t, /NOT|not confirmed/.test(t) ? 'wait' : 'good'); }
  if (copy && copied(copy.told)) row(copied(copy.told).trim(), copy.told.failed ? 'wait' : 'good');
  for (const m of all.slice().reverse()) if (m.to !== 'submit') row(`Email to ${who(m.to)}: sent ${clock(m.time)}.`, 'good');
  if (!mine.length && !r.dirty && !pressed && $('mailmsg').textContent.startsWith('No internet. Saved')) $('mailmsg').textContent = '';
  $('receipts').replaceChildren(...rows); $('mailgo').disabled = pressed || !hasAny(r); $('mailgo').textContent = pressed ? 'Sending' : 'Submit';
}
/* Jason, 1 January 2027: a tablet works the way Station 1 does. Submit files everything in the call folder and the folder of record, prints the attendance and the run report at Station 1, emails everybody on the attendance, and sends the officer in charge the link. Station 2 is one extra tap. Field Notes never print. */
let presses = {}, extra = new Set();
function drawPresses() {
  const r = report, on = (r.crew || []).length, form = wrote(r.form), l = (on || form) && presses[2] ? [['print2', 'Print at Station 2 too']] : []; for (const k of [...extra]) if (!l.some(x => x[0] === k)) extra.delete(k); $('printbox').hidden = !l.length;
  $('printto').replaceChildren(...l.map(([k, words]) => { const b = tile(words, '', extra.has(k)); b.type = 'button'; b.id = k; b.onclick = () => { extra.has(k) ? extra.delete(k) : extra.add(k); drawPresses(); }; return b; }));
  const what = [r.quick ? '' : 'Field Notes', on ? 'attendance' : '', form ? 'run report' : ''].filter(Boolean), list = what.length > 1 ? what.slice(0, -1).join(', ') + ' and ' + what.slice(-1) : what[0];
  $('goesto').textContent = `${on ? 'Only the officer in charge should submit attendance from a tablet. ' : ''}${list ? `The ${list} ${what.length > 1 || !r.quick ? 'go' : 'goes'} to the call folder and the folder of record.` : 'Nothing is filled in yet.'} ${r.by ? r.by + ' gets the link.' : 'Nobody is in charge yet, so the Captain gets the link.'}${on || form ? presses[1] ? ` The ${[on ? 'attendance' : '', form ? 'run report' : ''].filter(Boolean).join(' and ')} ${on && form ? 'print' : 'prints'} at Station 1.` : ' Station 1 has no printer set yet, so nothing prints there.' : ''}${on ? ' Everybody on the call gets one email, after the last sheet is in.' : ''}`;
  $('sendtitle').textContent = r.quick ? 'Submit this report' : 'Submit these notes'; $('morebox').hidden = $('mailpeople').hidden = !!r.quick; $('gofull').hidden = !r.quick; $('private').hidden = !!r.quick;
}
/* ---- the run report: the boxes of Form 14. Saved a moment after each change, and before the screen changes. ---- */
let runTimer = null, runForm = {};
async function saveRun() { if (!runTimer) return; clearTimeout(runTimer); runTimer = null; const f = structuredClone(runForm); await change(r => { if (wrote(f)) r.form = f; else delete r.form; }); }
function drawRun() {
  if (!report || step !== 'runstep') return; const crews = {}; for (const p of [...(report.crew || [])].filter(p => p.unit).sort((a, b) => byLine(a.who, b.who))) (crews[p.unit] = crews[p.unit] || []).push(p.who);
  runForm = structuredClone(report.form || {}); drawReport($('runform'), runForm, crews, () => { clearTimeout(runTimer); runTimer = setTimeout(() => saveRun().then(() => drawTabs()).catch(() => {}), 400); });
}
setInterval(() => { if (report && !document.hidden) ATLAS.printCheck(report.id).catch(() => {}); }, 10000);

/* Signing never holds anything back: unsigned notes are saved and sent like any others. It needs the internet, because the PIN is checked by the company list and never kept here. */
function drawSign() {
  const r = report, on = inked(r), l = roster.filter(m => /^(y|act|capt)/i.test(m[3] || '')).map(whoIs).sort(byLine), had = $('signer').value; $('signbox').hidden = !!r.private; $('signtitle').textContent = r.quick ? 'Sign this report' : 'Sign these notes'; $('signform').hidden = on;
  $('signstate').textContent = on ? `Signed by ${r.signed.who}, ${r.signed.on}. If anything changes, it has to be signed again.` : r.signed ? 'NOT SIGNED. The notes changed after they were signed.' : 'NOT SIGNED. Unsigned still saves and sends. Sign when you are done and on Wi-Fi.';
  if ($('signer').options.length !== l.length + 1) { $('signer').replaceChildren(...['', ...l].map(w => { const o = document.createElement('option'); o.value = w; o.textContent = w || 'Pick your name'; return o; })); $('signer').value = l.includes(had) ? had : l.includes(r.writer) ? r.writer : l.includes(r.by) ? r.by : ''; }
}
$('signform').onsubmit = async e => {
  e.preventDefault(); const pin = $('signpin').value, me = $('signer').value, say = t => { $('signstate').textContent = t; }; $('signpin').value = '';
  if (!me || !pin) return say('Pick your name and type your PIN.'); if (navigator.onLine === false) return say('No internet. Your notes are saved. Sign when you are back on Wi-Fi.');
  $('signgo').disabled = true; say('Checking');
  try {
    await saveAnswers(); await savePhotoText(); await saveOpenNote(); clearTimeout(timer); await finishAll(); const id = report.id, at = report.changed, a = await ATLAS.desk('sign', { report: id, sum: at, me, pin }), signed = { who: a.who, on: a.on, at };
    /* Written without touching "changed", because the signature is tied to it. */
    await db('reports', 'readwrite', s => { const q = s.get(id); q.onsuccess = () => { const r = q.result; if (!r) return; r.signed = signed; r.dirty = true; s.put(r); }; }); if (report && report.id === id) { report.signed = signed; report.dirty = true; }
    await finishAll(); ATLAS.upload(); await state();
  } catch (err) { say(err.why === 'net' ? 'No answer from the company Drive. Your notes are saved. Try again.' : err.message); } finally { $('signgo').disabled = false; }
};

/* ---- screens ---- */
async function state() {
  drawTabs();
  /* Read the reports before the waiting list. A report joins that list before it stops being "dirty", so this order can never show "In Drive" too early. */
  const all = (await db('reports', 'readonly', q => q.getAll())).sort((a, b) => b.started - a.started), dirty = report && report.dirty;
  const s = await ATLAS.status(), proof = await ATLAS.receipts().catch(() => new Map()), waiting = id => s.list.filter(e => e.folder && e.folder.id === id).length;
  announce(all, proof, waiting);
  if (report) {
    const n = waiting(report.id);
    const got = proof.get(report.id), sure = !dirty && !report.dirty && !n && report.sent; drawReceipts(s, got, !!(dirty || report.dirty || n)); drawSign();
    $('state').dataset.state = report.private || !sure ? '' : 'good';
    $('state').textContent = report.private ? 'Private. Saved on this tablet only.' : !s.tablet ? 'Saved on this tablet. This tablet is not linked to Drive yet.' : dirty || report.dirty || n ? 'Saved on this tablet. Uploads by itself on Wi-Fi.' : report.sent ? `In the company Drive.${got && got.report ? ` Confirmed ${clock(got.report)}.` : ''}` : '';
    return;
  }
  $('none').hidden = all.length > 0;
  $('list').replaceChildren(...all.map(r => {
    const li = make('li'), a = make('a'), n = r.items.length; a.href = '#' + r.id;
    a.append(make('b', [r.number ? 'Call ' + r.number : r.cad ? 'CAD ' + r.cad : 'No call number yet', (r.types || []).map(p => QUESTIONS.said(r, p) || QUESTIONS.last(p))[0]].filter(Boolean).join(': ')), make('span', `${r.address ? r.address + '\n' : ''}${day(r.started)}, ${r.quick ? 'attendance and run report only' : `${n} item${n === 1 ? '' : 's'}`}. ${(r.crew || []).length ? '' : 'Nobody listed yet. '}${r.private ? 'Private, only on this tablet' : r.dirty || waiting(r.id) || !s.tablet ? 'Waiting to upload' : `In Drive${(proof.get(r.id) || {}).report ? ', confirmed ' + clock(proof.get(r.id).report) : ''}`}`));
    li.append(a); return li;
  }));
}
const dropPhoto = id => db('photos', 'readwrite', s => { s.delete(id); s.delete('small-' + id); });
/* A small copy for the list, so a report with a hundred photos still opens and scrolls quickly. Made once, then kept beside the photo. */
const small = new Map();
async function smallOf(i) {
  let b = await db('photos', 'readonly', s => s.get('small-' + i.id));
  if (!b) { const v = await pictureOf({ ...i, marks: [] }, 320); b = await (await new Promise(ok => v.toBlob(ok, 'image/jpeg', 0.8))).arrayBuffer(); await db('photos', 'readwrite', s => { s.put(b, 'small-' + i.id); }).catch(() => {}); }
  if (!i.marks || !i.marks.length) return new Blob([b], { type: 'image/jpeg' });
  const pic = await createImageBitmap(new Blob([b], { type: 'image/jpeg' })), v = document.createElement('canvas'), g = v.getContext('2d'); v.width = pic.width; v.height = pic.height; g.drawImage(pic, 0, 0); pic.close(); paintMarks(g, v.width, v.height, i.marks);
  return new Promise(ok => v.toBlob(ok, 'image/jpeg', 0.8));
}
let listing = 0;
async function drawItems() {
  if (!report) return; /* the report was closed while a change was being saved */
  const mine = ++listing, r = report, rows = [], live = new Set(r.items.map(i => i.id)); for (const [id, x] of small) if (!live.has(id)) { URL.revokeObjectURL(x.url); small.delete(id); }
  for (const i of r.items) {
    const li = make('li'), text = make('div');
    if (i.kind === 'photo') {
      const img = make('img'); img.alt = '';
      const look = JSON.stringify(i.marks || []); let x = small.get(i.id);
      if (!x || x.look !== look) try { const url = URL.createObjectURL(await smallOf(i)); if (x) URL.revokeObjectURL(x.url); small.set(i.id, x = { url, look }); } catch { /* the words still show */ }
      if (x) img.src = x.url;
      li.append(img);
      text.append(make('b', `Photo ${i.no}`), make('span', [i.label, i.marks && i.marks.length && 'With drawing', i.text, i.lat != null && where(i)].filter(Boolean).join('\n')));
      const b = make('button', 'Note or draw', 'small'); b.onclick = async () => { await savePhotoText(); askLabel([i.id]); }; li.append(text, b);
    } else {
      text.append(make('b', i.kind === 'note' ? `Note ${i.no}` : `Location ${i.no}`), make('span', i.kind === 'note' ? i.text : `${i.text || 'No description'}\n${where(i)}`)); li.append(text);
      if (i.kind === 'note') { const b = make('button', 'Edit', 'small'); b.onclick = () => showNote(i); li.append(b); }
    }
    const x = make('button', 'Remove', 'small');
    x.onclick = async () => {
      if (x.dataset.sure) { await change(r => { r.items = r.items.filter(k => k.id !== i.id); }); if (i.kind === 'photo') await dropPhoto(i.id); drawItems(); state(); }
      else { x.dataset.sure = 1; x.textContent = 'Tap again'; setTimeout(() => { delete x.dataset.sure; x.textContent = 'Remove'; }, 4000); }
    };
    li.append(x); rows.push(li);
  }
  if (mine !== listing || r !== report) return; /* a newer list is already on its way */
  $('items').replaceChildren(...rows);
}
const panels = ['labels', 'noteform', 'placeform', 'drawpanel'];
function panel(id) { panels.forEach(p => { $(p).hidden = p !== id; }); if (id !== 'placeform') stopGps(); if (id !== 'labels') savePhotoText().then(saved => saved && drawItems()); if (id) $(id).scrollIntoView({ block: 'nearest' }); }

/* One part of the report on the screen at a time. The tabs jump anywhere, in any order, and a check mark shows what is filled in. */
const STEPS = [['call', 'Call'], ['media', 'Photos'], ['typestep', 'Type'], ['actstep', 'Actions'], ['crewstep', 'Attendance'], ['runstep', 'Run report'], ['finish', 'Finish']];
/* The quick way: only the attendance and the run report. Everything typed carries over if the officer goes on to the full Field Notes. */
const QUICK = [['call', 'Call'], ['crewstep', 'Attendance'], ['runstep', 'Run report'], ['finish', 'Submit']], steps = () => report && report.quick ? QUICK : STEPS;
let step = 'call';
const filled = {
  call: r => r.address && r.by && r.writer, media: r => r.items.length, typestep: r => (r.types || []).length, actstep: r => ((r.answers || {}).actions || []).length,
  crewstep: r => (r.crew || []).length && (onUnit(r, '').length ? 'due' : true), runstep: r => Object.keys(r.form || {}).length, finish: () => false,
};
function drawTabs() {
  if (!report) return;
  $('title').textContent = report.number ? 'Call ' + report.number : report.address || (report.cad ? 'CAD ' + report.cad : report.quick ? 'Attendance and run report' : 'New call');
  if ($('tabs').children.length !== steps().length) $('tabs').replaceChildren(...steps().map(([id, name]) => { const b = make('button', name); b.dataset.step = id; b.onclick = () => goStep(id); return b; }));
  for (const b of $('tabs').children) {
    const f = filled[b.dataset.step](report), name = steps().find(x => x[0] === b.dataset.step)[1];
    b.className = f === 'due' ? 'due' : f ? 'ok' : ''; b.setAttribute('aria-label', name + (f === 'due' ? ', someone needs a unit' : f ? ', filled in' : ''));
    if (b.dataset.step === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  }
}
function showStep() {
  for (const [id] of STEPS) $(id).hidden = id !== step;
  const l = steps(), n = l[l.findIndex(x => x[0] === step) + 1]; document.body.classList.toggle('quick', !!(report && report.quick)); $('next').textContent = n ? 'Next: ' + n[1] : 'Done'; drawTabs();
}
/* Screen changes take turns. Two at once could leave a report on the screen that is no longer open. */
let turn = Promise.resolve(); const inTurn = work => turn = turn.catch(() => {}).then(work);
const goStep = id => inTurn(() => toStep(id));
async function toStep(id) {
  if (!report) return; if (id === step) return scrollTo(0, 0);
  await saveOpenNote(); await saveAnswers(); await savePhotoText(); panel(null); await drawItems();
  step = id; finding = typeCat = actCat = placeCat = ''; everyone = extraType = false; drawTypes(); drawAsks(); drawRun(); showStep(); await state(); scrollTo(0, 0);
}
$('next').onclick = () => { const l = steps(), n = l[l.findIndex(x => x[0] === step) + 1]; if (n) goStep(n[0]); else location.hash = ''; };

const route = () => inTurn(async () => { $('one').inert = $('all').inert = true; try { await showReport(); } finally { $('one').inert = $('all').inert = false; } });
let refused = false;
async function showReport() {
  const going = location.hash.slice(1); if (report && report.id === going && !$('one').hidden) return;
  try { await leave(); refused = false; } catch (err) { console.error(err); if (!refused && report) { refused = true; history.replaceState(null, '', '#' + report.id); toast('NOT saved. This tablet may be out of space. Clear some space first. Tap again to leave anyway.'); return; } }
  await enter();
}
async function leave() {
  if (report && report.number !== $('number').value.trim()) await change(r => { r.number = $('number').value.trim(); });
  await fixNumber(); /* the Android back button leaves without ever leaving the box */
  await saveOpenNote(); await saveAnswers(); await savePhotoText(); labeling = []; stopSearches();
  /* A report that was opened and left empty is thrown away. */
  if (report && !hasAny(report) && !report.sent && !adding.has(report.id)) await db('reports', 'readwrite', s => s.delete(report.id));
}
async function enter() {
  const id = location.hash.slice(1), found = id && await db('reports', 'readonly', s => s.get(id));
  report = found || null; if (id && !found) history.replaceState(null, '', location.pathname);
  $('all').hidden = !!report; $('one').hidden = !report; panel(null); $('mailmsg').textContent = ''; extra = new Set(); pullSaid = ''; ATLAS.printers().then(p => { presses = p; if (report) state(); });
  if (report) {
    /* Reports started in an earlier version kept these two somewhere else. */
    const old = report.answers || {}; if (old.address && !report.address) report.address = old.address; if (old.party && !report.poc) report.poc = old.party;
    if (typeof old.aiddept === 'string') { old.aidother = old.aiddept; delete old.aiddept; }
    const cars = Object.keys(old).filter(k => /^vehicle\d$/.test(k)).sort(); if (cars.length) { old.vehicles = [...(old.vehicles || []), ...cars.map(k => ({ notes: old[k] }))]; cars.forEach(k => delete old[k]); }
    for (const k of FIELDS) $(k).value = report[k] || ''; showPlan();
    drawNumber(); step = STEPS[0][0]; showStep(); $('one').inert = false; /* the first tab is ready to type in at once. The rest fills in behind it. */
    roster = await ATLAS.roster(); $('bylist').hidden = true; sendTo = new Map(); sendAll = wholeRoster = false; $('to').value = '';
    opened = finding = ''; everyone = false; extraType = false; typeCat = actCat = placeCat = ''; members = roster.map(whoIs).sort(byLine); past = (await db('reports', 'readonly', s => s.getAll())).sort((a, b) => b.started - a.started); before = past.flatMap(q => (q.crew || []).map(c => c.who).reverse()); lastCall = past.find(q => q.id !== report.id && (q.crew || []).length); seeAll.clear(); drawPrivate(); drawMail(); drawTypes(); drawAsks(); await drawItems(); }
  else finishAll();
  if (report) ATLAS.profile().then(me => { $('from').textContent = `This report comes from: ${me.name || 'Tablet not linked yet'}, ID ${me.id}`; }).catch(() => {});
  showStep(); await state(); scrollTo(0, 0);
}
const blank = () => ({ id: crypto.randomUUID(), address: '', cad: '', number: '', by: '', writer: '', poc: '', pocphone: '', started: Date.now(), changed: Date.now(), dirty: false, next: { photo: 1, note: 1, place: 1 }, items: [] });
$('newquick').onclick = async () => { const r = { ...blank(), quick: true }; await keep(r); location.hash = r.id; };
$('gofull').onclick = async () => { await change(r => { delete r.quick; }); await finishAll(); drawMail(); showStep(); await toStep('media'); toast('This is now the full Field Notes. The attendance and run report came along.'); };
$('new').onclick = async () => { const r = blank(); await keep(r); location.hash = r.id; };
/* Started from an address in Recon. If this tablet already has notes for that address from today, those open instead of a second set. */
async function fromRecon() {
  if (location.hash === '#quick') { const r = { ...blank(), quick: true }; await keep(r); history.replaceState(null, '', '#' + r.id); return; }
  const want = new URLSearchParams(location.hash.slice(1)).get('address'); if (!want) return; const address = want.trim().slice(0, 200), same = t => t.trim().toLowerCase() === address.toLowerCase();
  const old = (await db('reports', 'readonly', s => s.getAll())).filter(q => same(q.address || '') && Date.now() - q.started < 12 * 36e5).sort((a, b) => b.started - a.started)[0], r = old || { ...blank(), address, recon: address };
  if (!old) await keep(r); history.replaceState(null, '', '#' + r.id);
}
/* Every run number is written 27-0003, with the year the call was started, so one call is never filed two ways. See runno.js. */
const yearOf = started => String(new Date(started || Date.now()).getFullYear()).slice(2), callNo = (t, started) => RUNNO.full(t, yearOf(started)), drawNumber = RUNNO.box($('number'), () => yearOf(report && report.started));
async function fixNumber() { const r = report; if (!r || !r.number) return; const n = callNo(r.number, r.started); if (n === r.number) return; $('number').value = n; await change(q => { q.number = n; }); await state(); }
$('number').addEventListener('change', () => { fixNumber().catch(() => {}); });
for (const k of FIELDS) $(k).addEventListener('input', () => { change(r => { r[k] = $(k).value.trim(); }).then(state); });
/* Officer in charge: type a name or line number and tap it, or just type any name. */
let roster = [];
const whoIs = m => `${m[0]} ${m[1]}`.trim();
/* The writer box offers the last few people who wrote reports on this tablet, but never fills itself in: tablets are shared, and a wrong name is worse than none. */
let naming = 'by';
const writers = () => { try { return JSON.parse(localStorage.getItem('atlas46-writers') || '[]'); } catch { return []; } };
async function setName(id, w) {
  $(id).value = w; $('bylist').hidden = true; remember(w); if (id === 'writer') try { localStorage.setItem('atlas46-writers', JSON.stringify([w, ...writers().filter(x => x !== w)].slice(0, 3))); } catch { /* only a shortcut */ }
  await change(r => { r[id] = w; }); state(); drawPeople();
}
function drawNames() {
  const find = $(naming).value.trim(), hits = members.includes(find) ? [] : find ? match(members, find).slice(0, 6) : naming === 'writer' ? [...new Set([$('by').value.trim(), ...writers()])].filter(w => members.includes(w)) : [], id = naming;
  $('bylist').replaceChildren(...hits.map(w => { const b = make('button', w); b.onclick = () => setName(id, w); return b; })); $('bylist').hidden = !hits.length;
}
for (const id of ['by', 'writer']) {
  $(id).addEventListener('focus', () => { naming = id; drawNames(); }); $(id).addEventListener('input', () => { naming = id; drawNames(); });
  /* Typed only a line number and moved on: fill in the name that goes with it. */
  $(id).addEventListener('change', () => { const was = $(id).value, r = report; setTimeout(() => { const hit = report === r && $(id).value === was && members.find(w => lineOf(w)[0].toLowerCase() === was.trim().toLowerCase()); if (hit) setName(id, hit); }, 300); });
}

/* Numbers are never reused, so "Photo 3" in the report is always "Photo 3" in the folder. */
const add = (r, kind, more) => { const i = { id: crypto.randomUUID(), kind, no: r.next[kind]++, by: r.writer || '', ...more }; r.items.push(i); return i; };

/* Reports that still have photos being saved. Leaving the screen does not stop them. */
const adding = new Map();
function addPhotos(files) { const r = report; if (!r || !files.length) return; const all = (adding.get(r.id) || Promise.resolve()).then(() => takePhotos(files, r)).catch(err => console.error(err)).finally(() => { if (adding.get(r.id) === all) adding.delete(r.id); }); adding.set(r.id, all); return all; }
async function takePhotos(files, r) {
  const own = () => report && report.id === r.id ? report : r, ids = []; if (own() === report) await savePhotoText();
  for (const f of files) {
    if (f.size > 30 * 1024 * 1024) { toast('That photo is over 30 MB and was not added.'); continue; }
    let id = crypto.randomUUID(), item, saved = false;
    try {
      const bytes = await f.arrayBuffer(), ext = (/\.([a-z0-9]{1,5})$/i.exec(f.name || '') || [, (f.type || 'image/jpeg').split('/')[1]])[1].toLowerCase(), mime = f.type || 'image/jpeg';
      await db('photos', 'readwrite', s => s.put(bytes, id));
      await change(q => { item = add(q, 'photo', { id, mime, ext, label: '', text: '', ...(own().private ? {} : { wait: true }) }); }, r); if (!item) { await dropPhoto(id); return; } saved = true;
      if (!own().private) await sendPhoto(own(), item);
    } catch (err) {
      console.error(err); if (!saved) { own().items = own().items.filter(k => k !== item); await dropPhoto(id).catch(() => {}); toast(`${ids.length ? `${ids.length} saved. The next photo was` : 'That photo was'} NOT saved. This tablet may be out of space. Clear some space and add it again.`); break; }
      toast('Photo saved, but this tablet is almost out of space. Clear some space so it can send.');
    }
    ids.push(id);
  }
  if (own() !== report) return state();
  await drawItems(); state(); if (ids.length && own() === report) askLabel(ids);
}
for (const id of ['camera', 'photo']) $(id).addEventListener('change', () => { const f = [...$(id).files]; $(id).value = ''; addPhotos(f); });
/* Labels and photo notes are optional. The photo is already saved, so this box can be ignored. Every tap and letter saves by itself. */
let labeling = [];
const isLabeled = i => labeling.includes(i.id);
function askLabel(ids) {
  if (!report) return; labeling = ids; const first = report.items.find(isLabeled); if (!first) { labeling = []; return; }
  $('labeltitle').textContent = ids.length > 1 ? `${ids.length} photos saved. Add a note or label if you want.` : `Photo ${first.no} saved. Add a note or label if you want.`;
  $('phototext').value = first.text || '';
  $('chips').replaceChildren(...LABELS.map(l => {
    const b = make('button', l); b.setAttribute('aria-pressed', first.label === l);
    b.onclick = async () => {
      const on = b.getAttribute('aria-pressed') !== 'true'; /* tap again to take it off */
      for (const c of $('chips').children) c.setAttribute('aria-pressed', c === b && on);
      await change(r => r.items.filter(isLabeled).forEach(i => { i.label = on ? l : ''; })); await drawItems(); state();
    };
    return b;
  }));
  $('drawopen').hidden = ids.length > 1; photoGps(); panel('labels');
}
/* Optional GPS on a photo. It is where the tablet is right now, so it is meant for photos taken on the spot.
   The search belongs to its photo: it keeps going, and saves by itself, even if the officer moves on to the next picture. */
let searches = [];
const stopSearches = () => { searches.forEach(s => s.stop()); searches = []; };
function photoGps() {
  const mine = report ? report.items.filter(isLabeled) : [], busy = searches.find(s => s.ids === labeling);
  $('photogps').textContent = busy ? 'Stop looking' : mine.some(i => i.lat != null) ? 'Remove GPS position' : 'Add GPS position';
  const t = busy ? busy.say : mine.length && mine[0].lat != null ? where(mine[0]) : ''; $('photofix').textContent = t; $('photofix').hidden = !t;
}
$('photogps').onclick = async () => {
  if (!report) return;
  const own = report, ids = labeling, mine = i => ids.includes(i.id), busy = searches.find(s => s.ids === ids);
  const end = say => { me.stop(); searches = searches.filter(s => s !== me); photoGps(); if (say && labeling === ids) { $('photofix').textContent = say; $('photofix').hidden = false; } };
  if (busy) { busy.stop(); searches = searches.filter(s => s !== busy); return photoGps(); }
  if (report.items.some(i => mine(i) && i.lat != null)) { await change(r => r.items.filter(mine).forEach(i => { delete i.lat; delete i.lon; delete i.acc; })); photoGps(); await drawItems(); return state(); }
  const me = { ids, say: navigator.onLine ? 'Finding your position. Stand outside if you can.' : 'Finding your position. With no internet the first time can take 2 to 4 minutes. Stand outside.', stop() { navigator.geolocation.clearWatch(me.watch); clearTimeout(me.timer); } };
  if (!navigator.geolocation) return end('This tablet cannot find its position.');
  let got = null; searches.push(me);
  me.timer = setTimeout(() => end(got ? '' : 'No position found. This tablet may not have GPS. The photo is still saved.'), 300000); /* with no internet the first position can take 2 to 4 minutes */
  me.watch = navigator.geolocation.watchPosition(async p => {
    const c = p.coords; if (got && c.accuracy >= got) return; got = c.accuracy;
    await change(r => r.items.filter(mine).forEach(i => { i.lat = c.latitude; i.lon = c.longitude; i.acc = c.accuracy; }), own);
    me.say = `Position saved, within about ${Math.round(got * 3.281)} ft. Looking for a better one.`;
    if (got <= 15) end(); else photoGps();
    await drawItems(); state();
  }, e => { if (e.code === 1) end('Location is not allowed. In Android Settings, allow Location for ATLAS 46.'); }, { enableHighAccuracy: true, maximumAge: 0 });
  photoGps();
};
/* ---- type of call, what we did, mutual aid. Everything else stays folded until it is opened. ---- */
let opened = '', seeAll = new Set(), typingAnswer = {}, extraType = false;
/* One tap for the types the company uses most. Two taps for anything else: the RMS category, then the type. */
let typeCat = '', actCat = '';
const tile = (text, small, on) => { const b = make('button', text); b.setAttribute('aria-pressed', !!on); if (small) b.append(make('small', small)); return b; };
const cats = list => { const g = make('div', '', 'chips cats'); g.append(...list); return g; };
const backTo = go => { const b = make('button', 'Back to the short list', 'link'); b.onclick = go; return b; };
const under = p => p[1] === 'Medical Support' ? 'Any medical call' : p.slice(0, -1).join(' / ');
function drawTypes() {
  if (!report) return;
  const types = report.types || [], has = p => types.some(t => t.join() === p.join()), rows = [make('p', 'Type of call', 'head')];
  const grid = list => { const g = make('div', '', 'chips wide'); g.append(...list); return g; };
  const flip = async (p, say) => {
    await change(r => { const t = r.types || []; r.types = has(p) ? t.filter(x => x.join() !== p.join()) : [...t, p].slice(0, 3); const k = p.join('|'); r.said = { ...r.said }; if (say && has(p) === false) r.said[k] = say; else delete r.said[k]; });
    extraType = false; typeCat = ''; drawTypes(); drawAsks(); state();
  };
  const type = (p, small) => { const say = has(p) && QUESTIONS.said(report, p), b = tile(say || QUESTIONS.last(p), say ? QUESTIONS.name(p) : small ? (has(p) || p[0] === 'Medical' ? under(p) : p[0]) : p[1] === 'Medical Support' ? 'Any medical call' : '', has(p)); b.dataset.t = p.join('|'); b.onclick = () => flip(p); return b; };
  if (types.length) { rows.push(grid(types.map(p => type(p, true)))); $('types').dataset.picked = types.length; } else delete $('types').dataset.picked;
  if (types.length && !extraType) {
    if (types.length < 3) { const b = make('button', 'Add another type', 'link'); b.onclick = () => { extraType = true; drawTypes(); }; rows.push(b); }
    rows.push(make('p', 'Wrong one? Tap it to take it off.', 'hint'));
  } else {
    const plain = QUESTIONS.PLAIN.filter(([, p]) => !has(p));
    if (!typeCat && plain.length) rows.push(make('p', 'Detectors and cooking', 'sub'), cats(plain.map(([say, p]) => { const b = tile(say, QUESTIONS.last(p)); b.dataset.say = say; b.onclick = () => flip(p, say); return b; })));
    if (!typeCat) rows.push(make('p', 'Most used', 'sub'), grid(QUESTIONS.TOP.filter(p => !has(p)).map(p => type(p, true))));
    else rows.push(backTo(() => { typeCat = ''; drawTypes(); }));
    rows.push(make('p', 'All types', 'sub'));
    rows.push(cats(QUESTIONS.TYPES.map(([k, sets]) => {
      const only = sets.length === 1 && sets[0][1].length === 1 && sets[0][1][0], b = tile(k, '', typeCat === k); b.dataset.c = k; b.classList.add('cat');
      b.onclick = () => { if (only) return flip(only); typeCat = typeCat === k ? '' : k; drawTypes(); }; return b;
    })));
    const cat = QUESTIONS.TYPES.find(c => c[0] === typeCat);
    if (cat) { const box = make('div', '', 'open'); for (const [h, list] of cat[1]) { if (h) box.append(make('p', h, 'sub')); box.append(grid(list.map(p => type(p)))); } rows.push(box); }
  }
  $('types').replaceChildren(...rows);
}
function drawActions(q, box) {
  const v = (report.answers || {})[q.id] || [], grid = list => { const g = make('div', '', 'chips wide'); g.append(...list); return g; };
  const flip = async x => { const now = (report.answers || {})[q.id] || []; await answer(q.id, now.includes(x) ? now.filter(k => k !== x) : q.alone.includes(x) ? [x] : [...now.filter(k => !q.alone.includes(k)), x]); drawAsks(); };
  const act = (x, small) => { const p = x.split(' / '), one = q.alone.includes(x) || p.length === 1, b = tile(one ? x : p.slice(1).join(' / '), small && !one ? p[0] : '', v.includes(x)); b.dataset.a = x; b.onclick = () => flip(x); return b; };
  if (actCat) box.append(backTo(() => { actCat = ''; drawAsks(); }));
  else box.append(make('p', 'Common for this call', 'sub'), grid([...q.options, ...v.filter(x => !q.options.includes(x))].map(x => act(x, true))));
  box.append(make('p', 'All actions', 'sub'));
  box.append(cats(q.cats.map(([k, list]) => {
    const n = list.filter(x => v.includes(x)).length, b = tile(k, list.length > 1 && n ? `${n} picked` : '', list.length > 1 ? actCat === k : n); b.dataset.c = k; b.classList.add('cat');
    b.onclick = () => { if (list.length === 1) return flip(list[0]); actCat = actCat === k ? '' : k; drawAsks(); }; return b;
  })));
  const cat = q.cats.find(c => c[0] === actCat);
  if (cat) { const o = make('div', '', 'open'); o.append(make('p', cat[0], 'sub'), grid(cat[1].map(x => act(x)))); box.append(o); }
  return box;
}
async function answer(id, v) { await change(r => { const a = r.answers || (r.answers = {}); if (v === '' || v == null || (Array.isArray(v) && !v.length)) delete a[id]; else a[id] = v; }); state(); }
/* Long official names are shortened on the buttons. The report always has the full name. */
const short = x => (x.split(' / ').length > 1 && /^(Command And|Hazardous Sit|Provide|Residential|Commercial|Health|Education|Roadway|Outdoor|Emergency Med|Suppression|Search Str|Information|Personnel)/.test(x) ? x.replace(/^[^/]+ \/ /, '') : x.replace(/^Ventilation \/ (.*)$/, '$1 Ventilation'));
/* ---- vehicles: one card each, saved letter by letter. ---- */
const CARS = ['Sedan', 'Coupe', 'SUV', 'Pickup truck', 'Van', 'Motorcycle', 'Box truck', 'Tractor trailer', 'Bus', 'Other'], STATES = ['NJ', 'PA', 'NY'], HITS = ['Front', 'Rear', 'Driver side', 'Passenger side', 'Rollover', 'Airbags'];
const CARBOX = [['type', 'Type'], ['make', 'Make and model'], ['color', 'Color'], ['plate', 'License plate'], ['state', 'State'], ['damage', 'Damage'], ['notes', 'Notes']];
let cars = [], carTimer = null;
async function saveCars() { clearTimeout(carTimer); carTimer = null; await answer('vehicles', cars.map(c => Object.fromEntries(CARBOX.map(([k]) => [k, (c[k] || '').trim()]).filter(x => x[1]))).filter(c => Object.keys(c).length)); countGroups(); }
function drawCars(box) {
  const bare = c => !CARBOX.some(([k]) => c[k]), tidyCars = () => { for (const [n, b] of [...list.children].entries()) b.querySelector('.carhead button').hidden = cars.length === 1 && bare(cars[n]); };
  const put = (c, k, v, now) => { c[k] = v; tidyCars(); clearTimeout(carTimer); if (now) return saveCars(); carTimer = setTimeout(saveCars, 400); };
  const card = (c, n) => {
    const b = make('div', '', 'car'), head = make('div', '', 'carhead'), x = make('button', 'Remove', 'small'); head.append(make('p', `Vehicle ${n + 1}`), x);
    x.onclick = async () => { if (!x.dataset.sure && CARBOX.some(([k]) => c[k])) { x.dataset.sure = 1; x.textContent = 'Tap again'; setTimeout(() => { delete x.dataset.sure; x.textContent = 'Remove'; }, 4000); return; } cars.splice(n, 1); if (!cars.length) cars.push({}); await saveCars(); drawAll(); };
    const field = (k, t, more = {}) => { const l = make('label', t), f = make(more.long ? 'textarea' : 'input'); f.dataset.car = k; f.autocomplete = 'off'; f.spellcheck = !!more.long; if (more.long) f.rows = 3; if (more.caps) f.autocapitalize = more.caps; if (more.max) f.maxLength = more.max; if (more.hint) f.placeholder = more.hint; f.value = c[k] || ''; f.oninput = () => { put(c, k, f.value); if (more.then) more.then(); }; l.append(f); return [l, f]; };
    const chips = (list, on, tap) => { const g = make('div', '', 'chips'), paint = () => [...g.children].forEach(q => q.setAttribute('aria-pressed', on(q.textContent))); for (const t of list) { const q = make('button', t); q.onclick = async () => { await tap(t); paint(); }; g.append(q); } paint(); return [g, paint]; };
    const [types] = chips(CARS, t => c.type === t, t => put(c, 'type', c.type === t ? '' : t, true));
    const [state, stateBox] = field('state', 'State', { caps: 'characters', max: 20, then: () => paintState() }), [states, paintState] = chips(STATES, t => (c.state || '').trim().toUpperCase() === t, t => { stateBox.value = c.state === t ? '' : t; return put(c, 'state', stateBox.value, true); });
    const has = () => (c.damage || '').split(',').map(t => t.trim()).filter(Boolean), [damage, damageBox] = field('damage', 'Damage', { hint: 'Tap below or type it', then: () => paintHits() });
    const [hits, paintHits] = chips(HITS, t => has().includes(t), t => { damageBox.value = (has().includes(t) ? has().filter(k => k !== t) : [...has(), t]).join(', '); return put(c, 'damage', damageBox.value, true); });
    const two = (...l) => { const g = make('div', '', 'pair'); g.append(...l); return g; };
    b.append(head, make('p', 'Type', 'sub'), types, two(field('make', 'Make and model', { caps: 'words', hint: 'Like Honda Civic' })[0], field('color', 'Color', { caps: 'words' })[0]), two(field('plate', 'License plate', { caps: 'characters', max: 12 })[0], state), states, damage, hits, field('notes', 'Anything else', { long: true })[0]);
    return b;
  };
  const list = make('div', '', 'cars'), more = make('button', 'Add another vehicle', 'pick'), drawAll = () => { list.replaceChildren(...cars.map(card)); tidyCars(); };
  more.onclick = () => { cars.push({}); drawAll(); list.lastChild.scrollIntoView({ block: 'start' }); };
  cars = structuredClone((report.answers || {}).vehicles || []); if (!cars.length) cars.push({}); drawAll(); box.append(list, more); return box;
}
/* Location type works like type of call: common ones first, then the RMS category, then the type. Picking one folds the list away. */
let placeCat = '';
function drawPlace(q, box) {
  const v = (report.answers || {})[q.id] || '', grid = list => { const g = make('div', '', 'chips wide'); g.append(...list); return g; };
  const spot = (x, small) => { const p = x.split(' / '), b = tile(p.slice(1).join(' / ') === p[0] ? p[0] : p.slice(1).join(' / '), small ? p[0] : '', v === x); b.dataset.p = x; b.onclick = async () => { placeCat = ''; await answer(q.id, v === x ? '' : x); drawAsks(); }; return b; };
  if (v) { box.append(grid([spot(v, true)]), make('p', 'Wrong one? Tap it to take it off.', 'hint')); return box; }
  if (placeCat) box.append(backTo(() => { placeCat = ''; drawAsks(); })); else box.append(make('p', 'Common for this call', 'sub'), grid(q.options.map(x => spot(x, true))));
  box.append(make('p', 'All locations', 'sub'), cats(q.cats.map(([k, list]) => { const b = tile(k, '', placeCat === k); b.dataset.c = k; b.classList.add('cat'); b.onclick = async () => { if (list.length === 1) { await answer(q.id, list[0]); placeCat = ''; } else placeCat = placeCat === k ? '' : k; drawAsks(); }; return b; })));
  const cat = q.cats.find(c => c[0] === placeCat); if (cat) { const o = make('div', '', 'open'); o.append(make('p', cat[0], 'sub'), grid(cat[1].map(x => spot(x)))); box.append(o); }
  return box;
}
function drawQuestion(q) {
  const v = (report.answers || {})[q.id], box = make('div', '', 'q'); box.dataset.id = q.id; box.append(make('p', q.ask));
  if (q.hint) box.append(make('p', q.hint, 'hint'));
  const field = () => {
    const f = make(q.long ? 'textarea' : 'input'); if (q.long) f.rows = q.tall ? 12 : 4; if (q.kind === 'number') f.inputMode = 'decimal'; f.autocomplete = 'off'; f.setAttribute('aria-label', q.ask);
    f.value = q.type && q.options.includes(v) ? '' : v || ''; if (q.type) f.placeholder = 'Or type it'; else if (q.placeholder) f.placeholder = q.placeholder;
    const store = () => { clearTimeout(typingAnswer[q.id]); delete typingAnswer[q.id]; return answer(q.id, f.value.trim()).then(countGroups); };
    f.oninput = () => { clearTimeout(typingAnswer[q.id]); typingAnswer[q.id] = setTimeout(store, 400); }; f.onblur = () => { if (typingAnswer[q.id]) store(); };
    return f;
  };
  if (q.kind === 'vehicles') return drawCars(box);
  if (q.kind === 'place') return drawPlace(q, box);
  if (q.cats) return drawActions(q, box);
  if (!q.options) { box.append(field()); return box; }
  const many = q.kind === 'many', on = x => many ? (v || []).includes(x) : v === x, wide = q.all && seeAll.has(q.id), picked = [].concat(v || []).filter(x => !q.options.includes(x) && !q.type);
  const chips = make('div', '', 'chips' + (q.label ? ' few' : wide || q.options.some(x => short(x).length > 16) ? ' wide' : '')); box.append(chips);
  for (const x of wide ? q.all : q.label ? q.all.filter(k => q.options.includes(k) || picked.includes(k)) : [...q.options, ...picked]) {
    const b = q.label ? tile(...q.label(x), on(x)) : make('button', wide ? x : short(x)); b.setAttribute('aria-pressed', on(x));
    b.onclick = async () => {
      const now = (report.answers || {})[q.id], solo = q.alone || [];
      if (many) { const l = now || []; await answer(q.id, l.includes(x) ? l.filter(k => k !== x) : solo.includes(x) ? [x] : [...l.filter(k => !solo.includes(k)), x]); }
      else { await answer(q.id, now === x ? '' : x); seeAll.delete(q.id); }
      drawAsks();
    };
    chips.append(b);
  }
  if (q.all) { const b = make('button', wide ? 'Short list' : 'See all', 'soft'); b.onclick = () => { if (wide) seeAll.delete(q.id); else seeAll.add(q.id); drawAsks(); }; chips.append(b); }
  if (q.type) box.append(field());
  return box;
}
function countGroups() {
  const asks = QUESTIONS.build(report);
  for (const g of $('groups').children) { const n = asks.filter(q => q.group === g.dataset.name && QUESTIONS.answered(report, q)).length; g.querySelector('summary span').textContent = n ? `${n} filled in` : ''; }
}
function drawAsks() {
  if (!report) return;
  const asks = QUESTIONS.build(report), names = [...new Set(asks.map(q => q.group))].filter(Boolean);
  $('quickasks').replaceChildren(...asks.filter(q => !q.group).map(drawQuestion));
  $('groups').replaceChildren(...names.map(name => {
    const g = make('details', '', 'group'), top = make('summary', name); top.append(make('span')); g.dataset.name = name; g.append(top); g.open = name === opened;
    if (g.open) g.append(...asks.filter(q => q.group === name).map(drawQuestion));
    top.onclick = async e => { e.preventDefault(); await saveAnswers(); opened = opened === name ? '' : name; drawAsks(); }; /* one row open at a time keeps the screen short */
    return g;
  }));
  countGroups(); drawCrew();
}
/* ---- who was there. Tap everyone who came, then tap the unit or station for the whole group. Do it again for the next unit.
   A person is on the list once. Picked but not assigned yet means unit is '' and the row says so until it is fixed. ---- */
/* The company's own unit codes, 26 December 2026. Station 46 is for members who came in but stayed at the firehouse. The RMS calls that 46FIRE. */
const STATION = 'Station 46', UNITS = [STATION, 'B46', 'C46', 'CAR461', 'CAR462', 'CAR463', 'DC46', 'E461', 'E462', 'GAT46', 'PT46', 'S46', 'TL46', 'TRL463', 'U46'];
const onUnit = (r, u) => (r.crew || []).filter(c => c.unit === u).map(c => c.who).sort(byLine);
/* Line number order everywhere: 003, 184, then C01, FM1, J27. Names without a number go last. */
const lineOf = who => (/^(\S*\d\S*)\s+(.+)$/.exec(who) || [, '', who]).slice(1), byLine = (a, b) => { const [x, n] = lineOf(a), [y, m] = lineOf(b); return !x - !y || x.localeCompare(y, 'en', { numeric: true }) || n.localeCompare(m); };
const people = n => `${n} ${n === 1 ? 'person' : 'people'}`;
let finding = '', everyone = false, members = [];
let past = [], lastCall = null; /* the newest other call on this tablet that has people on it */
let before = []; /* people on the calls still on this tablet, in case the shortcut list was lost in a crash */
const recent = () => { let l = []; try { l = JSON.parse(localStorage.getItem('atlas46-crew') || '[]'); } catch { /* use the calls */ } return [...new Set([...l, ...before])]; };
const remember = who => { try { localStorage.setItem('atlas46-crew', JSON.stringify([who, ...recent().filter(x => x !== who)].slice(0, 40))); } catch { /* only a shortcut */ } };
/* Tap a name: picks it. Tap it again: takes it off. Tap someone who already has a unit: picks them up to be moved. */
async function pick(who) {
  const now = (report.crew || []).find(c => c.who === who);
  await change(r => { r.crew = (r.crew || []).filter(c => c.who !== who && !(lineOf(who)[0] && lineOf(c.who)[0] && lineOf(c.who)[1] === lineOf(who)[1])); /* someone with two numbers, like a member who is also a fire marshal, counts once */ if (!now || now.unit) r.crew.push({ unit: '', who }); });
  if (!now) remember(who);
  if (!(report.crew || []).length) await change(r => { delete r.crewCopied; });
  finding = ''; drawCrew(); state();
}
async function assign(u) { await change(r => { r.crew.forEach(c => { if (!c.unit) c.unit = u; }); }); finding = ''; everyone = false; drawCrew(); state(); }
/* Every word typed has to start some part of the name or the line number. */
const match = (list, find) => { const words = find.toLowerCase().split(/\s+/).filter(Boolean); return list.filter(w => { const l = w.toLowerCase(), parts = l.split(/[\s,'\u2019-]+/); return words.every(x => l.startsWith(x) || parts.some(p => p.startsWith(x)) || l.split(' ').some(p => p.startsWith(x))); }); };
/* People just picked, then the ones picked on earlier calls, then whoever matches what is typed. Nobody scrolls a long list unless they ask to. */
function choices() {
  const picked = onUnit(report, ''), find = finding.toLowerCase(), all = (report.crew || []).map(c => c.who), list = members.length ? recent().filter(w => members.includes(w)) : recent();
  if (find) return match([...new Set([...members, ...list, ...all])], find).sort(byLine).slice(0, 12);
  const led = [report.by, report.writer].filter(w => members.includes(w)); /* whoever ran or wrote the call is offered first, because they are the easiest to forget */
  return [...new Set([...picked, ...(everyone ? members : [...new Set([...led, ...list])]).filter(w => !all.includes(w)).slice(0, everyone ? 999 : 12)])].sort(byLine);
}
function drawPeople() {
  const box = $('people'); if (!box) return;
  const found = choices(), on = onUnit(report, '');
  const out = found.map(who => { const b = make('button', who), at = ((report.crew || []).find(c => c.who === who) || {}).unit; b.setAttribute('aria-pressed', on.includes(who)); if (at) b.append(make('small', 'Now on ' + at)); b.onclick = () => pick(who); return b; });
  if (finding && !found.some(w => w.toLowerCase() === finding.toLowerCase())) { const w = finding, b = make('button', `Add "${w}"`, 'soft'); b.onclick = () => pick(w); out.push(b); }
  if (!finding && members.length) { const b = make('button', everyone ? 'Short list' : 'See all', 'soft'); b.onclick = () => { everyone = !everyone; drawPeople(); }; out.push(b); }
  box.replaceChildren(...out);
}
/* ---- who the stations and the other tablets listed for this call. The last answer stays on the tablet, so it can be read with no internet. ---- */
const PULLED = 'atlas46-pulled', pulledAll = () => { try { return JSON.parse(localStorage.getItem(PULLED) || '[]'); } catch { return []; } }, pulledFor = id => pulledAll().find(x => x.id === id), bare = w => w.replace(/^\S*\d\S*\s+/, '').toLowerCase();
const keepPulled = x => { try { localStorage.setItem(PULLED, JSON.stringify([x, ...pulledAll().filter(y => y.id !== x.id)].slice(0, 5))); } catch {} };
let pullSaid = '';
async function pull() {
  const id = report.id, r = report, done = t => { pullSaid = t; if (report && report.id === id) drawCrew(); };
  if (!callable(r)) return done('Which call is it? Add the address or a call number on the Call tab first.'); if (navigator.onLine === false) return done('This needs internet. Try again when you have a signal.');
  $('pull').disabled = true; $('pull').textContent = 'Checking the stations';
  try {
    const a = await ATLAS.desk('who', { id, call: { number: r.number || '', cad: r.cad || '', address: r.address || '', date: logOf(r, {}).date } });
    if (a.found) keepPulled({ id, time: Date.now(), ...a }); done(a.found ? '' : 'Nobody has filed anything for this call yet. Check that the address or the call number matches.');
  } catch (err) { console.error(err); done('Could not reach the company Drive. Try again in a minute.'); }
}
function pullBox() {
  const d = make('div', '', 'pull'), b = make('button', 'See who the stations listed', 'pick needsnet'), a = pulledFor(report.id); b.id = 'pull'; b.onclick = pull; d.append(b); if (pullSaid) d.append(make('p', pullSaid, 'due'));
  if (!a) return d;
  const mine = new Set((report.crew || []).map(p => bare(p.who))), more = []; d.append(make('p', `Checked ${clock(a.time)}.${a.number ? ` Run number ${a.number}.` : ''}`, 'hint'));
  for (const f of a.from) {
    d.append(make('p', `${f.name}: ${people(f.people.length)}${f.by ? ', by ' + f.by : ''}`, 'unit')); const by = new Map(); for (const p of f.people) by.set(p.unit || 'No unit', [...(by.get(p.unit || 'No unit') || []), p.who]);
    const l = make('ul', '', 'who'); for (const [u, w] of by) { const li = make('li'); li.append(make('b', u), ' ' + w.sort(byLine).join(', ')); l.append(li); } d.append(l);
    for (const p of f.people) if (!mine.has(bare(p.who))) { mine.add(bare(p.who)); more.push({ who: p.who, unit: UNITS.includes(p.unit) ? p.unit : /^Station/.test(p.unit) ? 'Station 46' : '' }); }
  }
  if (a.missing.length) d.append(make('p', `${a.missing.join(' and ')}: nothing filed yet.`, 'hint'));
  if (more.length) { const add = make('button', `Add ${people(more.length)} to my attendance`, 'pick'); add.id = 'pulladd'; add.onclick = async () => { await change(r => { const has = new Set((r.crew || []).map(p => bare(p.who))); r.crew = [...(r.crew || []), ...more.filter(p => !has.has(bare(p.who)))]; }); drawCrew(); state(); }; d.append(add); }
  else if (a.from.length) d.append(make('p', 'Everybody listed there is on your attendance too.', 'hint'));
  return d;
}
function drawCrew() {
  if (!report) return;
  const total = (report.crew || []).length, loose = onUnit(report, '').length;
  const head = make('p', 'Attendance log', 'head'); if (total) head.append(make('span', loose ? `${loose} need${loose === 1 ? 's' : ''} a unit` : people(total), loose ? 'due' : 'ok'));
  const box = make('div', '', 'q'), f = make('input'), list = make('div', '', 'chips wide'); list.id = 'people'; f.id = 'find'; f.autocomplete = 'off'; f.spellcheck = false; f.maxLength = 60; f.placeholder = 'Name or line number'; f.setAttribute('aria-label', 'Name or line number');
  f.oninput = () => { finding = f.value.trim(); drawPeople(); };
  box.append(head);
  box.append(pullBox());
  if (!total && lastCall) {
    const n = lastCall.crew.length, b = make('button', 'Same crew as last call', 'lastcrew'); b.append(make('small', `${people(n)}: ${[lastCall.number ? 'Call ' + lastCall.number : lastCall.cad ? 'CAD ' + lastCall.cad : '', lastCall.address, day(lastCall.started)].filter(Boolean).join(', ')}`));
    b.onclick = async () => { await change(r => { r.crew = lastCall.crew.map(c => ({ ...c })); r.crewCopied = true; }); finding = ''; drawCrew(); state(); }; box.append(b);
  }
  if (total && report.crewCopied) box.append(make('p', 'Copied from the last call. Check every name, so credit goes only to who was here.', 'due'));
  box.append(make('p', total ? '1. Tap everyone for the next unit' : '1. Tap everyone on the same unit'), f, list);
  if (loose) {
    const units = make('div', '', 'chips'); units.id = 'units';
    for (const u of UNITS) { const b = make('button', u); b.dataset.unit = u; b.onclick = () => assign(u); units.append(b); }
    box.append(make('p', `2. Where ${loose === 1 ? 'was this person' : `were these ${loose} people`}?`), units);
  }
  for (const u of UNITS) {
    const on = onUnit(report, u); if (!on.length) continue;
    const names = make('div', '', 'chips wide placed'); names.dataset.on = u; names.append(...on.map(who => { const b = make('button', who); b.onclick = () => pick(who); return b; }));
    box.append(make('p', `${u}: ${on.length}`, 'unit'), names);
  }
  if (total > loose) box.append(make('p', 'To move or remove someone, tap the name.', 'hint'));
  $('crew').replaceChildren(box); drawPeople();
}
/* Whatever is half typed is saved before leaving the screen. */
async function saveAnswers() { await saveRun(); if (carTimer) await saveCars(); for (const f of $('one').querySelectorAll('.q input,.q textarea')) { const id = f.closest('.q').dataset.id; if (typingAnswer[id]) { clearTimeout(typingAnswer[id]); delete typingAnswer[id]; await answer(id, f.value.trim()); } } }

let captioning;
async function savePhotoText() {
  clearTimeout(captioning);
  const text = $('phototext').value.trim();
  if (!report || !labeling.length || !report.items.some(i => isLabeled(i) && (i.text || '') !== text)) return;
  await change(r => r.items.filter(isLabeled).forEach(i => { i.text = text; }));
  return true;
}
$('phototext').addEventListener('input', () => { clearTimeout(captioning); captioning = setTimeout(() => savePhotoText().then(drawItems).then(state), 600); });
$('labeldone').onclick = async () => { panel(null); await savePhotoText(); await drawItems(); state(); };

/* ---- drawing with a finger. Every line saves as soon as the finger lifts. ---- */
let drawing = null, tool = 'pen';
const drawn = () => report && report.items.find(i => i.id === drawing);
$('drawopen').onclick = async () => {
  await savePhotoText(); drawing = labeling[0]; const i = drawn(); if (!i) return; const base = await pictureOf({ ...i, marks: [] }, 1400), c = $('canvas'), g = c.getContext('2d');
  c.width = base.width; c.height = base.height; let line = null;
  const show = () => { g.drawImage(base, 0, 0); paintMarks(g, c.width, c.height, [...((drawn() || {}).marks || []), ...(line ? [line] : [])]); };
  const save = work => change(r => { const k = r.items.find(x => x.id === drawing); k.marks = work(k.marks || []); k.markId = k.markId || crypto.randomUUID(); k.redraw = true; }).then(() => { show(); state(); });
  const at = e => { const b = c.getBoundingClientRect(), fit = v => Math.round(Math.min(1, Math.max(0, v)) * 1e4) / 1e4; return [fit((e.clientX - b.left) / b.width), fit((e.clientY - b.top) / b.height)]; };
  c.onpointerdown = e => { if (line) return; e.preventDefault(); c.setPointerCapture(e.pointerId); line = { t: tool, p: [at(e)], by: e.pointerId }; show(); };
  c.onpointermove = e => { if (!line || line.by !== e.pointerId) return; const q = at(e); if (line.t === 'arrow') line.p = [line.p[0], q]; else line.p.push(q); show(); };
  const end = keep => e => { if (!line || line.by !== e.pointerId) return; const { t, p } = line; line = null; if (keep && !(t === 'arrow' && p.length < 2)) save(m => [...m, { t, p }]); else show(); };
  c.onpointerup = end(true); c.onpointercancel = end(false);
  $('undo').onclick = () => { if ((drawn().marks || []).length) save(m => m.slice(0, -1)); }; $('wipe').onclick = () => { if ((drawn().marks || []).length) save(() => []); };
  $('drawtitle').textContent = `Photo ${i.no}`; pickTool(tool); show(); panel('drawpanel');
};
function pickTool(t) { tool = t; $('pen').setAttribute('aria-pressed', t === 'pen'); $('arrow').setAttribute('aria-pressed', t === 'arrow'); }
$('pen').onclick = () => pickTool('pen'); $('arrow').onclick = () => pickTool('arrow');
$('drawdone').onclick = async () => { panel(null); drawing = null; await drawItems(); state(); };

/* ---- keep private. Nothing about the report leaves the tablet while this is on: no Drive, no email. It also means no backup, and the screen says so. ---- */
function drawPrivate() {
  if (!report) return;
  const on = !!report.private; $('private').setAttribute('aria-pressed', on);
  $('private').querySelector('small').textContent = !on ? 'Off. This report goes to the company Drive.' : 'On. Only on this tablet, with no backup. Anyone using this tablet can open it.' + (report.leaked ? ' Part of it may have reached Drive before you turned this on, and stays there until someone deletes it.' : '');
  $('mailform').hidden = on; $('mailoff').hidden = !on;
}
let switching = false;
$('private').onclick = async () => {
  if (switching) return; switching = true; $('private').disabled = true; $('private').querySelector('small').textContent = 'One moment';
  try {
    const r = report; await saveAnswers(); await savePhotoText();
    if (!r.private) {
      await adding.get(r.id); await change(q => { q.private = true; }, r);
      await (busy || Promise.resolve()).catch(() => {}); /* a report being finished right now must not join the line afterwards */
      const { gone, sending } = await ATLAS.forget(r.id), sent = r.items.filter(i => i.kind === 'photo').some(i => !gone.includes(i.id)) || r.sent && !gone.includes(r.id);
      if (sent || sending && gone.length) await change(q => { q.leaked = true; }, r);
    } else {
      await change(q => { q.private = false; q.leaked = false; q.items.forEach(i => { if (i.kind === 'photo') i.wait = true; if (i.marks && i.marks.length) i.redraw = true; }); }, r); /* the photos join the line with the report, just below */
    }
    await state(); finishAll();
  } finally { switching = false; $('private').disabled = false; if (report) drawPrivate(); }
};
$('erase').onclick = async () => {
  const b = $('erase'), say = 'Delete this report from the tablet';
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete it for good'; setTimeout(() => { delete b.dataset.sure; b.textContent = say; }, 4000); return; }
  const r = report; delete b.dataset.sure; b.textContent = say; if (!r) return; clearTimeout(typing); clearTimeout(timer); stopSearches(); $('one').inert = true;
  await inTurn(async () => {
    await (busy || Promise.resolve()).catch(() => {}); report = null; await adding.get(r.id);
    for (const i of r.items) if (i.kind === 'photo') await dropPhoto(i.id);
    await db('reports', 'readwrite', s => s.delete(r.id)); history.replaceState(null, '', location.pathname);
  }); await route();
};

/* A half-written note is kept as it is typed and becomes a real note if the officer leaves without tapping Save. */
let editing = null;
function showNote(i) { editing = i ? i.id : null; $('note').value = i ? i.text : ''; panel('noteform'); $('note').focus(); }
$('addnote').onclick = () => showNote(null);
async function writeNote(final) {
  const text = $('note').value.trim();
  if (!report || !text) return;
  await change(r => { const i = r.items.find(k => k.id === editing); if (i) i.text = text; else editing = add(r, 'note', { text }).id; });
  if (final) editing = null;
}
let typing; $('note').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => writeNote(false).then(state), 600); });
async function saveOpenNote() { clearTimeout(typing); if (report && !$('noteform').hidden) await writeNote(true); $('note').value = ''; editing = null; }
$('noteform').onsubmit = async e => { e.preventDefault(); await saveOpenNote(); panel(null); await drawItems(); state(); };

/* ---- location. GPS needs no internet, but the tablet must have a GPS chip. Without one, the typed description still saves. ---- */
let watch = null, best = null, waited;
function stopGps() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; clearTimeout(waited); }
$('addplace').onclick = () => {
  stopGps(); best = null; $('placename').value = ''; panel('placeform');
  const say = t => { $('fix').textContent = t; };
  if (!navigator.geolocation) return say('This tablet cannot find its position. Type the location below.');
  say(navigator.onLine ? 'Finding your position. Stand outside if you can.' : 'Finding your position. With no internet the first time can take 2 to 4 minutes. Stand outside.');
  waited = setTimeout(() => { if (!best) say('No position yet. Keep waiting outside, or type the location below. With no internet it can take 2 to 4 minutes.'); }, 45000);
  watch = navigator.geolocation.watchPosition(p => {
    if (!best || p.coords.accuracy <= best.acc) best = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy };
    const ft = Math.round(best.acc * 3.281);
    say(`Position found, within about ${ft} ft. ${ft > 300 ? 'This is only a rough area.' : ft > 50 ? 'Wait a moment for a better one, or save now.' : 'Good to save.'}`);
  }, e => say(e.code === 1 ? 'Location is not allowed. In Android Settings, allow Location for ATLAS 46. You can still type the location below.' : 'No position yet. Type the location below, or keep waiting outside.'),
  { enableHighAccuracy: true, maximumAge: 0 });
};
$('placeform').onsubmit = async e => {
  e.preventDefault(); const text = $('placename').value.trim();
  if (!best && !text) { $('fix').textContent = 'No position yet. Type the location first.'; return; }
  const b = best; await change(r => add(r, 'place', { text, lat: b && b.lat, lon: b && b.lon, acc: b && b.acc })); panel(null); await drawItems(); state();
};

/* Emailing. Nothing is ever emailed on its own and nobody is picked for you, the officer in charge included: notes can be kept private.
   Up to four people, or every line officer with one tap. Replies are not steered to anyone either. */
let sendTo = new Map(), sendAll = false, wholeRoster = false; /* address: name */
const isMail = t => /^[a-z0-9._+-]+@ahco1\.com$/.test(t), MOST = 4;
const officers = () => new Map(roster.filter(m => isMail(m[2] || '') && /^y/i.test(m[3] || '')).map(m => [m[2], m[1]]));
function drawMail() {
  const line = officers(), say = t => { $('mailmsg').textContent = t; };
  const chip = (mail, who, small) => {
    const b = tile(who, small, sendTo.has(mail) || sendAll && line.has(mail)); b.type = 'button'; b.dataset.mail = mail; if (!mail) b.disabled = true;
    b.onclick = () => { if (sendAll && line.has(mail)) { sendAll = false; say('All officers cleared. Tap the ones you want.'); return drawMail(); } if (sendTo.has(mail)) sendTo.delete(mail); else if (sendTo.size >= MOST) return say(`Up to ${MOST} people. Tap one to take them off first.`); else sendTo.set(mail, who); $('to').value = ''; say(''); drawMail(); };
    return b;
  };
  $('mailall').hidden = !line.size; $('mailall').textContent = sendAll ? 'Clear all officers' : `Select all ${line.size} officers`; $('mailall').onclick = () => { sendAll = !sendAll; if (sendAll) for (const m of line.keys()) sendTo.delete(m); say(''); drawMail(); };
  const quick = new Map(line); for (const [m, w] of sendTo) if (!quick.has(m)) quick.set(m, w);
  $('mailto').replaceChildren(...line.size ? [] : [make('p', 'The officer list loads the next time this tablet is on Wi-Fi.', 'hint')], ...[...quick].map(([m, w]) => chip(m, w)));
  const find = $('to').value.trim(), known = [...roster].sort((a, b) => byLine(whoIs(a), whoIs(b))), hits = find && !find.includes('@') ? new Set(match(known.map(whoIs), find)) : null;
  $('mailfound').replaceChildren(...known.filter(m => hits ? hits.has(whoIs(m)) : wholeRoster).map(m => chip(isMail(m[2] || '') ? m[2] : '', m[1], `${m[0]}  ${isMail(m[2] || '') ? m[2] : 'No company email'}`)));
  $('mailroster').textContent = wholeRoster ? 'Hide the roster' : 'Show the full roster'; $('mailroster').hidden = !known.length;
}
$('to').oninput = drawMail; $('mailroster').onclick = () => { wholeRoster = !wholeRoster; drawMail(); };
$('mailform').onsubmit = async e => {
  e.preventDefault(); const r = report, typed = $('to').value.trim().toLowerCase(), say = t => { $('mailmsg').textContent = t; };
  if (typed && !isMail(typed)) return say(typed.includes('@') ? 'Use a company address ending in @ahco1.com.' : 'Tap the name you want, or type the full company email.');
  if (typed && !sendTo.has(typed) && sendTo.size >= MOST) return say(`Up to ${MOST} people. Tap one to take them off first.`);
  if (typed) sendTo.set(typed, typed);
  if (pressed) return; pressed = true; const stop = t => { pressed = false; say(t); };
  if (r.quick) { try { await saveAnswers(); } catch { return stop('NOT saved. This tablet may be out of space.'); } if (!callable(r)) return stop('Which call was it? Add the address or a call number on the Call tab.'); if (!(r.crew || []).length && !Object.keys(r.form || {}).length) return stop('Add the people on the call, or fill in the run report, first.'); }
  $('mailgo').disabled = true; $('mailgo').textContent = 'Sending'; const at = extra.has('print2') ? ['2'] : [], sheets = (r.crew || []).length || wrote(r.form), copies = !!(r.crew || []).length; extra = new Set();
  const list = r.quick ? [] : [...new Map([...(sendAll ? officers() : []), ...sendTo])], names = ['the company Drive', ...(sheets ? (presses[1] ? ['1', ...at] : at).map(n => `the Station ${n} printer`) : []), ...(copies ? ['everybody on the attendance'] : []), ...(r.quick ? [] : [...(sendAll ? ['all officers'] : []), ...sendTo.values()])].join(', '); sendTo = new Map(); sendAll = false; $('to').value = ''; drawMail();
  try {
  await saveAnswers(); await savePhotoText(); clearTimeout(timer); await finishAll(); /* the newest report goes first, then the emails */
  const queued = (await ATLAS.status()).list, sum = String(r.changed);
  const twin = queued.find(e => e.folder && e.folder.id === r.id && e.mail === 'submit'), want = [...new Set([...at, ...(twin && twin.at || [])])].sort(), mail = copies || !!(twin && twin.copies); /* what was picked on an earlier Submit still waiting is kept */
  if (!twin || twin.sum !== sum || String(twin.at) !== String(want) || !!twin.copies !== mail) { await ATLAS.dropMail(r.id, 'submit'); await ATLAS.queue({ id: crypto.randomUUID(), app: 'Report', by: r.by, title: `Submit report ${called(r)}`, folder: folderOf(r), mail: 'submit', sum, quick: !!r.quick, at: want, copies: mail }); }
  for (const [to, who] of list) await ATLAS.queue({ id: crypto.randomUUID(), app: 'Report', by: r.by, title: `Email report ${called(r)} to ${who}`, folder: folderOf(r), mail: to });
  say(navigator.onLine === false ? `No internet. Saved, and set to send to ${names}. It goes out by itself when there is internet.` : `Set to send to ${names}.`);
  await Promise.race([ATLAS.upload(), new Promise(ok => setTimeout(ok, 20000))]);
  } finally { pressed = false; await state(); }
};

/* Home, from anywhere. The page is about to close, so everything typed is saved and the finished report joins the upload line first. */
let going = false;
/* Preplans opens on this address, already set to the kind of call that was picked. */
const callKind = r => { const t = (r.types || []).map(p => p.join(' ')).join(' '); return /Alarm/i.test(t) && !/\bCO\b|Carbon/i.test(t) ? 'alarm' : /Collision|Vehicle Fire|Extrication/i.test(t) ? 'crash' : /Gas|Carbon|\bCO\b|Hazardous Mat|Fuel|Spill|Odor/i.test(t) ? 'gas' : /Vegetation|Grass|Wildland|Outside Fire|Brush/i.test(t) ? 'brush' : /Fire|Smoke|Cooking|Chimney/i.test(t) ? 'fire' : 'all'; };
const showPlan = () => { $('preplan').hidden = $('address').value.trim().length < 4; };
$('address').addEventListener('input', showPlan);
for (const h of [...document.querySelectorAll('.home'), $('preplan')]) h.onclick = async e => {
  const to = h.id === 'preplan' ? 'plans.html#' + new URLSearchParams({ q: $('address').value.trim(), call: report ? callKind(report) : 'all', back: location.hash }) : './';
  e.preventDefault(); if (going) return; going = true; const slow = setTimeout(() => { h.lastChild.textContent = 'Saving'; }, 300);
  try {
    await saveOpenNote(); await saveAnswers(); await savePhotoText(); stopSearches(); clearTimeout(timer);
    await Promise.all([...adding.values()]);
    if (report && h.id !== 'preplan' && !hasAny(report) && !report.sent) await db('reports', 'readwrite', s => s.delete(report.id));
    await Promise.race([finishAll(), new Promise(ok => setTimeout(ok, 15000))]);
  } catch { /* what was saved stays saved, and the home screen finishes the rest */ }
  clearTimeout(slow); location.href = to;
};
addEventListener('pageshow', () => { going = false; for (const h of document.querySelectorAll('.home')) h.lastChild.textContent = 'Home'; $('preplan').textContent = 'What do we know about this address?'; });
addEventListener('hashchange', route);
document.addEventListener('visibilitychange', async () => { if (document.hidden) { clearTimeout(typing); if (report && !$('noteform').hidden) await writeNote(false); await savePhotoText(); await saveAnswers(); finishAll(); } });
catchUp().catch(() => {}).then(fromRecon).catch(err => { console.error(err); }).then(route).then(tidy).then(state);
ATLAS.start(() => { state().catch(() => {}); });
