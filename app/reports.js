/* ATLAS Reports. Everything is saved on the tablet as it is entered. Photos upload as they are taken.
   The finished report (Report.pdf) is rebuilt and sent again whenever the report changes. */
'use strict';
const $ = id => document.getElementById(id);
const make = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const LABELS = ['Side A', 'Side B', 'Side C', 'Side D', 'Inside', 'Vehicle', 'Other'];
const KEEP_DAYS = 7;
const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/* ---- storage ---- */
const open = new Promise((ok, no) => {
  const r = indexedDB.open('atlas46-reports', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('reports', { keyPath: 'id' }); r.result.createObjectStore('photos'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function db(store, mode, work) {
  const t = (await open).transaction(store, mode, { durability: 'strict' }), q = work(t.objectStore(store));
  return new Promise((ok, no) => { t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('Storage failed')); });
}
const FIELDS = ['address', 'cad', 'number', 'by', 'poc', 'pocphone'];
const hasAny = r => !!(r.items.length || r.number || r.cad || r.address || r.poc || r.pocphone || (r.types || []).length || (r.crew || []).length || Object.keys(r.answers || {}).length);
const keep = r => db('reports', 'readwrite', s => s.put(r));

const called = r => r.number ? r.number : r.cad ? 'CAD ' + r.cad : r.address || '(no number yet)';
let report = null;
/* Every change is saved at once. "dirty" means the finished report still has to be rebuilt. */
async function change(work) {
  const r = report; work(r); r.changed = Date.now(); r.dirty = true;
  try { await keep(r); } catch { $('state').textContent = 'NOT saved. The tablet may be full.'; throw new Error('not saved'); }
  later(); 
}
let timer; const later = () => { clearTimeout(timer); timer = setTimeout(finishAll, 20000); };

const folderOf = r => {
  const d = new Date(r.started), two = n => String(n).padStart(2, '0');
  const tidy = (x, n) => (x || '').replace(/[^\w .,()-]/g, '-').trim().slice(0, n), no = tidy(r.number, 30) || (r.cad ? 'CAD ' + tidy(r.cad, 30) : 'NO NUMBER');
  return { id: r.id, name: [no, tidy(r.address, 40), `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, r.id.slice(0, 4)].filter(Boolean).join(' ') };
};

/* ---- the finished report ---- */
/* The PDF's built-in lettering has no curly quotes or emoji. Swap what has an equal, mark what does not. */
const plain = s => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[^\n\x20-\x7e\xa0-\xff]/gu, '?');
/* A member left off the report gets no credit for the call, so the finished report says it plainly, at the top. Nothing on the screen gets in the way. */
function crewGaps(r) {
  const crew = r.crew || [], loose = crew.filter(c => !c.unit).length, last = (r.by || '').toLowerCase().split(/[\s,.]+/).filter(w => /^[a-z\u00c0-\u024f'\u2019-]{2,}$/.test(w) && !/^(jr|sr|ii|iii|iv)$/.test(w)).pop();
  if (!crew.length) return ['Nobody is listed on this call yet.'];
  return [loose && `${loose} ${loose === 1 ? 'person needs' : 'people need'} a unit or Station 46.`, last && !crew.some(c => c.who.toLowerCase().split(/[\s,]+/).includes(last)) && `${r.by} wrote this but is not listed. Add them if they were on the call.`].filter(Boolean);
}
const where = i => i.lat == null ? 'No GPS position. Location typed by the officer.' : `${i.lat.toFixed(6)}, ${i.lon.toFixed(6)}  (within about ${Math.round(i.acc * 3.281)} ft)`;
const mapLink = i => `https://www.google.com/maps/search/?api=1&query=${i.lat.toFixed(6)},${i.lon.toFixed(6)}`;
async function buildPdf(r) {
  const pin = i => { room(34); write(where(i), 12); doc.setTextColor(0, 70, 170).textWithLink('Open in Google Maps', L, y + 11, { url: mapLink(i) }); doc.setTextColor(0); y += 16; };
  const doc = new jspdf.jsPDF({ unit: 'pt', format: 'letter' }), L = 54, W = 504, END = 730; let y = 60;
  const room = h => { if (y + h > END) { doc.addPage(); y = 60; } };
  const write = (text, size, bold) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size);
    for (const line of doc.splitTextToSize(plain(text), W)) { room(size * 1.35); y += size; doc.text(line, L, y); y += size * 0.35; }
  };
  write('Annandale Hose Company No. 1', 11); y += 4;
  write('Report Prep', 22, true); y += 4;
  write(r.address || 'Address not given', 14, true); y += 2;
  write(`CAD #: ${r.cad || 'not entered'}     AHCO Call #: ${r.number || 'not entered'}`, 12, true);
  write(`Officer in charge of report: ${r.by || 'not given'}`, 12);
  if (r.poc || r.pocphone) write(`Point of contact: ${[r.poc, r.pocphone].filter(Boolean).join(', ')}`, 12);
  write(`Date started: ${day(r.started)}`, 12);
  write('Working notes for the RMS report. This is not the official report.', 10);
  const gaps = crewGaps(r); if (gaps.length) { y += 6; write('Check the attendance log before filing in the RMS', 12, true); write(gaps.join('\n'), 12); }
  y += 6; doc.setDrawColor(120).line(L, y, L + W, y); y += 12;
  if ((r.types || []).length || Object.keys(r.answers || {}).length) {
    (r.types || []).forEach((p, n) => write(`${n ? 'Incident Other Type' : 'Incident Primary Type'}: ${p[1] === 'Medical Support' ? 'Medical Support (pick the exact type in the RMS)' : QUESTIONS.name(p)}`, 12, true)); (r.types || []).map(p => QUESTIONS.said(r, p)).filter(Boolean).forEach(w => write(`Cause: ${w}`, 12)); y += 6;
    let group = ''; const asks = QUESTIONS.build(r), left = asks.filter(q => q.need && !QUESTIONS.answered(r, q)); if (!r.address) left.unshift({ goes: 'Location' }); if ((r.types || []).some(p => p[1] === 'Medical Support')) left.unshift({ goes: 'Medical Incident Type' });
    for (const q of asks) {
      if (!QUESTIONS.answered(r, q)) continue;
      if (q.group !== group) { group = q.group; y += 6; room(50); write(group, 13, true); y += 2; }
      const v = r.answers[q.id]; write(q.goes, 10, true); write(q.kind === 'vehicles' ? v.map(carLines).join('\n\n') : Array.isArray(v) ? v.join('\n') : String(v), 12); y += 4;
    }
    if (left.length) { y += 6; room(40); write('Still needed for the RMS', 13, true); y += 2; write(left.map(q => q.goes).join(', '), 12); }
    y += 6; doc.line(L, y, L + W, y); y += 14;
  }
  if ((r.crew || []).length) {
    const rows = r.crew.map(c => { const m = /^(\S*\d\S*)\s+(.+)$/.exec(c.who); return { line: m ? m[1] : '', name: m ? m[2] : c.who, unit: c.unit }; })
      .sort((a, b) => !a.line - !b.line || a.line.localeCompare(b.line, 'en', { numeric: true }) || a.name.localeCompare(b.name)), C = [L, L + 80, L + 330];
    const cells = (a, bold) => { room(18); doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(12); a.forEach((t, n) => doc.text(doc.splitTextToSize(plain(t), [70, 240, 170][n])[0] || '', C[n], y + 12)); y += 17; doc.setDrawColor(200).line(L, y, L + W, y); doc.setDrawColor(120); };
    room(80); write(`Attendance log: ${people(rows.length)}`, 13, true); y += 4; cells(['Line #', 'Name', 'Apparatus'], true);
    for (const c of rows) cells([c.line || '-', c.name, c.unit || 'NOT ASSIGNED YET']);
    y += 6; write(UNITS.filter(u => onUnit(r, u).length).map(u => `${u}: ${onUnit(r, u).length}`).join('     '), 11);
    if (onUnit(r, STATION).length) write('Station 46 means at the firehouse, not on an apparatus. It is 46FIRE in the RMS.', 10);
    y += 6; doc.line(L, y, L + W, y); y += 14;
  }
  for (const i of r.items) {
    if (i.kind === 'note') { room(40); write(`Note ${i.no}${i.by && i.by !== r.by ? ` (${i.by})` : ''}`, 12, true); write(i.text, 12); }
    if (i.kind === 'place') {
      room(50); write(`Location ${i.no}: ${i.text || 'no description'}`, 12, true); if (i.lat != null) pin(i); else write(where(i), 12);
    }
    if (i.kind === 'photo') {
      const title = `Photo ${i.no}${i.label ? `: ${i.label}` : ''}`, data = await db('photos', 'readonly', s => s.get(i.id));
      let pic = null;
      try {
        pic = await createImageBitmap(new Blob([data], { type: i.mime }));
        const k = Math.min(1, 1600 / Math.max(pic.width, pic.height)), c = document.createElement('canvas');
        c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height);
        const s = Math.min(W / c.width, 270 / c.height), w = c.width * s, h = c.height * s;
        room(h + 24); write(title, 12, true); doc.addImage(c.toDataURL('image/jpeg', 0.8), 'JPEG', L, y + 2, w, h, undefined, 'FAST'); y += h + 6;
      } catch { write(title, 12, true); write('This picture could not be shown here. The original is in the case folder.', 12); }
      finally { if (pic) pic.close(); }
      if (i.text) write(i.text, 12);
      if (i.lat != null) pin(i);
    }
    y += 14;
  }
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) { doc.setPage(p); doc.setFont('helvetica', 'normal').setFontSize(9).text(`ATLAS 46   ${plain(r.number || (r.cad ? 'CAD ' + r.cad : 'No call number'))}   Page ${p} of ${n}`, L, 760); }
  return doc.output('arraybuffer');
}

/* Rebuild and queue every report that changed. Runs shortly after a change, on Done, and when the app opens, so a crash cannot leave one behind. */
let busy = null;
function finishAll() { return busy = (busy || Promise.resolve()).catch(() => {}).then(async () => {
  for (const stored of await db('reports', 'readonly', s => s.getAll())) {
    if (!stored.dirty || !hasAny(stored)) continue;
    const at = stored.changed;
    await ATLAS.queue({ id: stored.id, app: 'Report', by: stored.by, title: `Report ${called(stored)}`, folder: folderOf(stored), replace: true,
      files: [{ name: 'Report.pdf', mime: 'application/pdf', bytes: await buildPdf(stored) }] });
    /* Mark it done only if nothing changed meanwhile. One transaction, so a change cannot slip in between. */
    await db('reports', 'readwrite', s => { const q = s.get(stored.id); q.onsuccess = () => { const now = q.result; if (now && now.changed === at) { now.dirty = false; now.sent = true; s.put(now); if (report && report.id === now.id) { report.dirty = false; report.sent = true; } } }; });
  }
  await state();
}); }

/* A numbered report clears itself off the tablet a week after its last change, once Drive has all of it. */
async function tidy() {
  const waiting = new Set((await ATLAS.status()).list.map(e => e.folder && e.folder.id));
  for (const r of await db('reports', 'readonly', s => s.getAll())) {
    if (!(r.number || r.cad) || r.dirty || waiting.has(r.id) || Date.now() - r.changed < KEEP_DAYS * 864e5) continue;
    for (const i of r.items) if (i.kind === 'photo') await db('photos', 'readwrite', s => s.delete(i.id));
    await db('reports', 'readwrite', s => s.delete(r.id));
  }
}

/* ---- screens ---- */
async function state() {
  drawTabs();
  const s = await ATLAS.status(), waiting = id => s.list.filter(e => e.folder && e.folder.id === id).length;
  if (report) {
    const n = waiting(report.id);
    $('state').textContent = !s.tablet ? 'Saved on this tablet. This tablet is not linked to Drive yet.' : report.dirty || n ? 'Saved on this tablet. Uploads by itself on Wi-Fi.' : report.sent ? 'Saved on this tablet and in the company Drive.' : '';
    return;
  }
  const all = (await db('reports', 'readonly', q => q.getAll())).sort((a, b) => b.started - a.started);
  $('none').hidden = all.length > 0;
  $('list').replaceChildren(...all.map(r => {
    const li = make('li'), a = make('a'), n = r.items.length; a.href = '#' + r.id;
    a.append(make('b', [r.number ? 'Call ' + r.number : r.cad ? 'CAD ' + r.cad : 'No call number yet', (r.types || []).map(p => QUESTIONS.said(r, p) || QUESTIONS.last(p))[0]].filter(Boolean).join(': ')), make('span', `${r.address ? r.address + '\n' : ''}${day(r.started)}, ${n} item${n === 1 ? '' : 's'}. ${(r.crew || []).length ? '' : 'Nobody listed yet. '}${r.dirty || waiting(r.id) || !s.tablet ? 'Waiting to upload' : 'In Drive'}`));
    li.append(a); return li;
  }));
}
let shown = [];
async function drawItems() {
  shown.forEach(u => URL.revokeObjectURL(u)); shown = [];
  const rows = [];
  for (const i of report.items) {
    const li = make('li'), text = make('div');
    if (i.kind === 'photo') {
      const img = make('img'); img.alt = '';
      const u = URL.createObjectURL(new Blob([await db('photos', 'readonly', s => s.get(i.id))], { type: i.mime })); shown.push(u); img.src = u; li.append(img);
      text.append(make('b', `Photo ${i.no}`), make('span', [i.label, i.text, i.lat != null && where(i)].filter(Boolean).join('\n')));
      const b = make('button', 'Note', 'small'); b.onclick = async () => { await savePhotoText(); askLabel([i.id]); }; li.append(text, b);
    } else {
      text.append(make('b', i.kind === 'note' ? `Note ${i.no}` : `Location ${i.no}`), make('span', i.kind === 'note' ? i.text : `${i.text || 'No description'}\n${where(i)}`)); li.append(text);
      if (i.kind === 'note') { const b = make('button', 'Edit', 'small'); b.onclick = () => showNote(i); li.append(b); }
    }
    const x = make('button', 'Remove', 'small');
    x.onclick = async () => {
      if (x.dataset.sure) { await change(r => { r.items = r.items.filter(k => k.id !== i.id); }); if (i.kind === 'photo') await db('photos', 'readwrite', s => s.delete(i.id)); drawItems(); state(); }
      else { x.dataset.sure = 1; x.textContent = 'Tap again'; setTimeout(() => { delete x.dataset.sure; x.textContent = 'Remove'; }, 4000); }
    };
    li.append(x); rows.push(li);
  }
  $('items').replaceChildren(...rows);
}
const panels = ['labels', 'noteform', 'placeform'];
function panel(id) { panels.forEach(p => { $(p).hidden = p !== id; }); if (id !== 'placeform') stopGps(); if (id !== 'labels') savePhotoText().then(saved => saved && drawItems()); if (id) $(id).scrollIntoView({ block: 'nearest' }); }

/* One part of the report on the screen at a time. The tabs jump anywhere, in any order, and a check mark shows what is filled in. */
const STEPS = [['call', 'Call'], ['media', 'Photos'], ['typestep', 'Type'], ['actstep', 'Actions'], ['crewstep', 'Attendance'], ['finish', 'Finish']];
let step = 'call';
const filled = {
  call: r => r.address && r.by, media: r => r.items.length, typestep: r => (r.types || []).length, actstep: r => ((r.answers || {}).actions || []).length,
  crewstep: r => (r.crew || []).length && (onUnit(r, '').length ? 'due' : true), finish: () => false,
};
function drawTabs() {
  if (!report) return;
  $('title').textContent = report.number ? 'Call ' + report.number : report.address || (report.cad ? 'CAD ' + report.cad : 'New call');
  if ($('tabs').children.length !== STEPS.length) $('tabs').replaceChildren(...STEPS.map(([id, name]) => { const b = make('button', name); b.dataset.step = id; b.onclick = () => goStep(id); return b; }));
  for (const b of $('tabs').children) {
    const f = filled[b.dataset.step](report), name = STEPS.find(x => x[0] === b.dataset.step)[1];
    b.className = f === 'due' ? 'due' : f ? 'ok' : ''; b.setAttribute('aria-label', name + (f === 'due' ? ', someone needs a unit' : f ? ', filled in' : ''));
    if (b.dataset.step === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  }
}
function showStep() {
  for (const [id] of STEPS) $(id).hidden = id !== step;
  const n = STEPS[STEPS.findIndex(x => x[0] === step) + 1]; $('next').textContent = n ? 'Next: ' + n[1] : 'Done'; drawTabs();
}
async function goStep(id) {
  if (id === step) return scrollTo(0, 0);
  await saveOpenNote(); await saveAnswers(); await savePhotoText(); panel(null); await drawItems();
  step = id; finding = typeCat = actCat = placeCat = ''; everyone = extraType = false; drawTypes(); drawAsks(); showStep(); await state(); scrollTo(0, 0);
}
$('next').onclick = () => { const n = STEPS[STEPS.findIndex(x => x[0] === step) + 1]; if (n) goStep(n[0]); else location.hash = ''; };

async function route() {
  await saveOpenNote(); await saveAnswers(); await savePhotoText(); labeling = []; stopSearches();
  /* A report that was opened and left empty is thrown away. */
  if (report && !hasAny(report) && !report.sent) await db('reports', 'readwrite', s => s.delete(report.id));
  const id = location.hash.slice(1), found = id && await db('reports', 'readonly', s => s.get(id));
  report = found || null;
  $('all').hidden = !!report; $('one').hidden = !report; panel(null); $('mailmsg').textContent = '';
  if (report) {
    /* Reports started in an earlier version kept these two somewhere else. */
    const old = report.answers || {}; if (old.address && !report.address) report.address = old.address; if (old.party && !report.poc) report.poc = old.party;
    if (typeof old.aiddept === 'string') { old.aidother = old.aiddept; delete old.aiddept; }
    const cars = Object.keys(old).filter(k => /^vehicle\d$/.test(k)).sort(); if (cars.length) { old.vehicles = [...(old.vehicles || []), ...cars.map(k => ({ notes: old[k] }))]; cars.forEach(k => delete old[k]); }
    for (const k of FIELDS) $(k).value = report[k] || '';
    roster = await ATLAS.roster(); $('bylist').hidden = true; sendTo = new Map(); sendAll = wholeRoster = false; $('to').value = '';
    opened = finding = ''; everyone = false; extraType = false; typeCat = actCat = placeCat = ''; members = roster.map(whoIs).sort(byLine); before = (await db('reports', 'readonly', s => s.getAll())).sort((a, b) => b.started - a.started).flatMap(q => (q.crew || []).map(c => c.who).reverse()); seeAll.clear(); step = STEPS[0][0]; drawMail(); drawTypes(); drawAsks(); await drawItems(); }
  else finishAll();
  showStep(); await state(); scrollTo(0, 0);
}
$('new').onclick = async () => {
  const r = { id: crypto.randomUUID(), address: '', cad: '', number: '', by: '', poc: '', pocphone: '', started: Date.now(), changed: Date.now(), dirty: false, next: { photo: 1, note: 1, place: 1 }, items: [] };
  await keep(r); location.hash = r.id;
};
for (const k of FIELDS) $(k).addEventListener('input', () => { change(r => { r[k] = $(k).value.trim(); }).then(state); });
/* Officer in charge: type a name or line number and tap it, or just type any name. */
let roster = [];
const whoIs = m => `${m[0]} ${m[1]}`.trim();
$('by').addEventListener('input', () => {
  const find = $('by').value.trim(), hits = find && !members.includes(find) ? match(members, find).slice(0, 4) : [];
  $('bylist').replaceChildren(...hits.map(w => { const b = make('button', w); b.onclick = async () => { $('by').value = w; $('bylist').hidden = true; remember(w); await change(r => { r.by = w; }); state(); drawMail(); drawPeople(); }; return b; }));
  $('bylist').hidden = !hits.length;
});

/* Numbers are never reused, so "Photo 3" in the report is always "Photo 3" in the folder. */
const add = (r, kind, more) => { const i = { id: crypto.randomUUID(), kind, no: r.next[kind]++, by: r.by, ...more }; r.items.push(i); return i; };

async function addPhotos(files) {
  await savePhotoText();
  const r = report, ids = [];
  for (const f of files) {
    if (f.size > 30 * 1024 * 1024) { $('state').textContent = 'That photo is over 30 MB and was not added.'; continue; }
    const bytes = await f.arrayBuffer(), id = crypto.randomUUID(), ext = (/\.([a-z0-9]{1,5})$/i.exec(f.name || '') || [, (f.type || 'image/jpeg').split('/')[1]])[1].toLowerCase(), mime = f.type || 'image/jpeg';
    await db('photos', 'readwrite', s => s.put(bytes, id));
    let item; await change(q => { item = add(q, 'photo', { id, mime, label: '', text: '' }); });
    await ATLAS.queue({ id, app: 'Report', by: r.by, title: `Photo ${item.no}, report ${called(r)}`, folder: folderOf(r), files: [{ name: `Photo ${item.no}.${ext}`, mime, bytes }] });
    ids.push(id);
  }
  if (report !== r) return;
  await drawItems(); state(); if (ids.length) askLabel(ids);
}
for (const id of ['camera', 'photo']) $(id).addEventListener('change', () => { const f = [...$(id).files]; $(id).value = ''; addPhotos(f); });
/* Labels and photo notes are optional. The photo is already saved, so this box can be ignored. Every tap and letter saves by itself. */
let labeling = [];
const isLabeled = i => labeling.includes(i.id);
function askLabel(ids) {
  labeling = ids; const first = report.items.find(isLabeled);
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
  photoGps(); panel('labels');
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
  const ids = labeling, mine = i => ids.includes(i.id), busy = searches.find(s => s.ids === ids);
  const end = say => { me.stop(); searches = searches.filter(s => s !== me); photoGps(); if (say && labeling === ids) { $('photofix').textContent = say; $('photofix').hidden = false; } };
  if (busy) { busy.stop(); searches = searches.filter(s => s !== busy); return photoGps(); }
  if (report.items.some(i => mine(i) && i.lat != null)) { await change(r => r.items.filter(mine).forEach(i => { delete i.lat; delete i.lon; delete i.acc; })); photoGps(); await drawItems(); return state(); }
  const me = { ids, say: 'Finding your position. Stand outside if you can.', stop() { navigator.geolocation.clearWatch(me.watch); clearTimeout(me.timer); } };
  if (!navigator.geolocation) return end('This tablet cannot find its position.');
  let got = null; searches.push(me);
  me.timer = setTimeout(() => end(got ? '' : 'No position found. This tablet may not have GPS. The photo is still saved.'), 60000);
  me.watch = navigator.geolocation.watchPosition(async p => {
    const c = p.coords; if (got && c.accuracy >= got) return; got = c.accuracy;
    await change(r => r.items.filter(mine).forEach(i => { i.lat = c.latitude; i.lon = c.longitude; i.acc = c.accuracy; }));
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
const carLines = (c, n) => [`Vehicle ${n + 1}`, ...CARBOX.filter(([k]) => c[k]).map(([k, t]) => `${t}: ${c[k]}`)].join('\n');
let cars = [], carTimer = null;
async function saveCars() { clearTimeout(carTimer); carTimer = null; await answer('vehicles', cars.map(c => Object.fromEntries(CARBOX.map(([k]) => [k, (c[k] || '').trim()]).filter(x => x[1]))).filter(c => Object.keys(c).length)); countGroups(); }
function drawCars(box) {
  const put = (c, k, v, now) => { c[k] = v; clearTimeout(carTimer); if (now) return saveCars(); carTimer = setTimeout(saveCars, 400); };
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
  const list = make('div', '', 'cars'), more = make('button', 'Add another vehicle', 'pick'), drawAll = () => list.replaceChildren(...cars.map(card));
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
/* The company's own unit codes, from Lt. Beim, 26 December 2026. Station 46 is for members who came in but stayed at the firehouse. The RMS calls that 46FIRE. */
const STATION = 'Station 46', UNITS = [STATION, 'B46', 'C46', 'CAR461', 'CAR462', 'CAR463', 'DC46', 'E461', 'E462', 'GAT46', 'PT46', 'S46', 'TL46', 'TRL463', 'U46'];
const onUnit = (r, u) => (r.crew || []).filter(c => c.unit === u).map(c => c.who).sort(byLine);
/* Line number order everywhere: 003, 184, then C01, FM1, J27. Names without a number go last. */
const lineOf = who => (/^(\S*\d\S*)\s+(.+)$/.exec(who) || [, '', who]).slice(1), byLine = (a, b) => { const [x, n] = lineOf(a), [y, m] = lineOf(b); return !x - !y || x.localeCompare(y, 'en', { numeric: true }) || n.localeCompare(m); };
const people = n => `${n} ${n === 1 ? 'person' : 'people'}`;
let finding = '', everyone = false, members = [];
let before = []; /* people on the calls still on this tablet, in case the shortcut list was lost in a crash */
const recent = () => { let l = []; try { l = JSON.parse(localStorage.getItem('atlas46-crew') || '[]'); } catch { /* use the calls */ } return [...new Set([...l, ...before])]; };
const remember = who => { try { localStorage.setItem('atlas46-crew', JSON.stringify([who, ...recent().filter(x => x !== who)].slice(0, 40))); } catch { /* only a shortcut */ } };
/* Tap a name: picks it. Tap it again: takes it off. Tap someone who already has a unit: picks them up to be moved. */
async function pick(who) {
  const now = (report.crew || []).find(c => c.who === who);
  await change(r => { r.crew = (r.crew || []).filter(c => c.who !== who && !(lineOf(who)[0] && lineOf(c.who)[0] && lineOf(c.who)[1] === lineOf(who)[1])); /* someone with two numbers, like a member who is also a fire marshal, counts once */ if (!now || now.unit) r.crew.push({ unit: '', who }); });
  if (!now) remember(who);
  finding = ''; drawCrew(); state();
}
async function assign(u) { await change(r => { r.crew.forEach(c => { if (!c.unit) c.unit = u; }); }); finding = ''; everyone = false; drawCrew(); state(); }
/* Every word typed has to start some part of the name or the line number. */
const match = (list, find) => { const words = find.toLowerCase().split(/\s+/).filter(Boolean); return list.filter(w => { const l = w.toLowerCase(), parts = l.split(/[\s,'\u2019-]+/); return words.every(x => l.startsWith(x) || parts.some(p => p.startsWith(x)) || l.split(' ').some(p => p.startsWith(x))); }); };
/* People just picked, then the ones picked on earlier calls, then whoever matches what is typed. Nobody scrolls a long list unless they ask to. */
function choices() {
  const picked = onUnit(report, ''), find = finding.toLowerCase(), all = (report.crew || []).map(c => c.who), list = members.length ? recent().filter(w => members.includes(w)) : recent();
  if (find) return match([...new Set([...members, ...list, ...all])], find).sort(byLine).slice(0, 12);
  return [...new Set([...picked, ...(everyone ? members : list).filter(w => !all.includes(w)).slice(0, everyone ? 999 : 12)])].sort(byLine);
}
function drawPeople() {
  const box = $('people'); if (!box) return;
  const found = choices(), on = onUnit(report, '');
  const out = found.map(who => { const b = make('button', who), at = ((report.crew || []).find(c => c.who === who) || {}).unit; b.setAttribute('aria-pressed', on.includes(who)); if (at) b.append(make('small', 'Now on ' + at)); b.onclick = () => pick(who); return b; });
  if (finding && !found.some(w => w.toLowerCase() === finding.toLowerCase())) { const w = finding, b = make('button', `Add "${w}"`, 'soft'); b.onclick = () => pick(w); out.push(b); }
  if (!finding && members.length) { const b = make('button', everyone ? 'Short list' : 'See all', 'soft'); b.onclick = () => { everyone = !everyone; drawPeople(); }; out.push(b); }
  box.replaceChildren(...out);
}
function drawCrew() {
  const total = (report.crew || []).length, loose = onUnit(report, '').length;
  const head = make('p', 'Attendance log', 'head'); if (total) head.append(make('span', loose ? `${loose} need${loose === 1 ? 's' : ''} a unit` : people(total), loose ? 'due' : 'ok'));
  const box = make('div', '', 'q'), f = make('input'), list = make('div', '', 'chips wide'); list.id = 'people'; f.id = 'find'; f.autocomplete = 'off'; f.spellcheck = false; f.maxLength = 60; f.placeholder = 'Name or line number'; f.setAttribute('aria-label', 'Name or line number');
  f.oninput = () => { finding = f.value.trim(); drawPeople(); };
  box.append(head, make('p', total ? '1. Tap everyone for the next unit' : '1. Tap everyone on the same unit'), f, list);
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
async function saveAnswers() { if (carTimer) await saveCars(); for (const f of $('one').querySelectorAll('.q input,.q textarea')) { const id = f.closest('.q').dataset.id; if (typingAnswer[id]) { clearTimeout(typingAnswer[id]); delete typingAnswer[id]; await answer(id, f.value.trim()); } } }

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
  say('Finding your position. Stand outside if you can.');
  waited = setTimeout(() => { if (!best) say('No position yet. This tablet may not have GPS. Type the location below, or keep waiting outside.'); }, 45000);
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
    b.onclick = () => { if (sendAll && line.has(mail)) return say('Already in all line officers.'); if (sendTo.has(mail)) sendTo.delete(mail); else if (sendTo.size >= MOST) return say(`Up to ${MOST} people. Tap one to take them off first.`); else sendTo.set(mail, who); $('to').value = ''; say(''); drawMail(); };
    return b;
  };
  const all = tile('All line officers', `${line.size} people, one tap`, sendAll); all.type = 'button'; all.id = 'mailall'; all.onclick = () => { sendAll = !sendAll; if (sendAll) for (const m of line.keys()) sendTo.delete(m); say(''); drawMail(); };
  $('mailall').replaceWith(line.size ? all : Object.assign(make('p', 'The officer list loads the next time this tablet is on Wi-Fi.', 'hint'), { id: 'mailall' }));
  const quick = new Map(line); for (const [m, w] of sendTo) if (!quick.has(m)) quick.set(m, w);
  $('mailto').replaceChildren(...[...quick].map(([m, w]) => chip(m, w)));
  const find = $('to').value.trim(), known = [...roster].sort((a, b) => byLine(whoIs(a), whoIs(b))), hits = find && !find.includes('@') ? new Set(match(known.map(whoIs), find)) : null;
  $('mailfound').replaceChildren(...known.filter(m => hits ? hits.has(whoIs(m)) : wholeRoster).map(m => chip(isMail(m[2] || '') ? m[2] : '', m[1], `${m[0]}  ${isMail(m[2] || '') ? m[2] : 'No company email'}`)));
  $('mailroster').textContent = wholeRoster ? 'Hide the roster' : 'Show the full roster'; $('mailroster').hidden = !known.length;
  const n = sendTo.size; $('mailgo').textContent = sendAll ? 'Send to all line officers' + (n ? ` and ${n} more` : '') : n > 1 ? `Send to ${n} people` : n ? `Send to ${[...sendTo.values()][0]}` : 'Send';
}
$('to').oninput = drawMail; $('mailroster').onclick = () => { wholeRoster = !wholeRoster; drawMail(); };
$('mailform').onsubmit = async e => {
  e.preventDefault(); const r = report, typed = $('to').value.trim().toLowerCase(), say = t => { $('mailmsg').textContent = t; };
  if (typed && !isMail(typed)) return say(typed.includes('@') ? 'Use a company address ending in @ahco1.com.' : 'Tap the name you want, or type the full company email.');
  if (typed && !sendTo.has(typed) && sendTo.size >= MOST) return say(`Up to ${MOST} people. Tap one to take them off first.`);
  if (typed) sendTo.set(typed, typed);
  if (!sendTo.size && !sendAll) return say('Tap who should get it first.');
  const list = [...new Map([...(sendAll ? officers() : []), ...sendTo])], names = [...(sendAll ? ['all line officers'] : []), ...sendTo.values()].join(', '); sendTo = new Map(); sendAll = false; $('to').value = ''; drawMail();
  await saveAnswers(); await savePhotoText(); await finishAll(); /* the newest report goes first, then the emails */
  for (const [to, who] of list) await ATLAS.queue({ id: crypto.randomUUID(), app: 'Report', by: r.by, title: `Email report ${called(r)} to ${who}`, folder: folderOf(r), mail: to });
  say(`Set to send to ${names}. It goes out by itself on Wi-Fi.`);
};

addEventListener('hashchange', route);
document.addEventListener('visibilitychange', async () => { if (document.hidden) { clearTimeout(typing); if (report && !$('noteform').hidden) await writeNote(false); await savePhotoText(); await saveAnswers(); finishAll(); } });
route().then(tidy).then(state);
ATLAS.start(() => { state().catch(() => {}); });
