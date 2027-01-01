/* THE COMPANY'S OWN FORMS. Decided 1 January 2027: the attendance sheet IS Form 15 in the Division drive. It is read from Drive every time a sheet is made, so a new version of the form is used at once.
   The files' IDs are the Script Properties FORM_15, FORM_14 and FORM_S1 (the Station 1 run report). They are not written here, because this code is public.
   Station 1 prints FORM_S1. Station 2, and the attendance from a tablet, print Form 15. The run report from a tablet is Form 14.
   Nothing about the form's layout is written here either. The boxes are found by their names, so these names have to stay when the form is changed:
     DATE, Line Number Completing Form, Incident Description
     a member's line: the line number first, like "906 (Standin, Al)" or "FM-9 (Example, Pat)", with an App. and a Stat. button
     a written line (OTHER, Blank row): any text box with an App. and a Stat. button to its right on the same line
     the Station 1 member: a text box whose name starts "Line no" and one that starts "Name", with the two buttons
   If the form cannot be opened or read, the older sheet is printed, so paper always comes out, and an administrator is told why. */
const FORM_OF = kind => kind === '1' || kind === 'f1' ? 'FORM_S1' : kind === '2' || /^a:/.test(kind) ? 'FORM_15' : kind === 'f2' || /^f:/.test(kind) ? 'FORM_14' : '', FORM_NAMES = { FORM_S1: 'Station 1 run report', FORM_15: 'Form 15, attendance', FORM_14: 'Form 14, incident report' };
const MADE_ = {}, READ_ = {};
/* The paper for one call as a PDF, on the company's own form. listOnly: the attendance without the run report, for the members' email, because a run report can hold an owner's name and phone number.
   If the form is missing or cannot be read, the older sheet is used and an administrator is told once. */
function paperPdf(c, kind, fixed, name, listOnly) {
  const made = formPdf_(c, kind, fixed, listOnly); return made ? Utilities.newBlob(made, 'application/pdf', name).setName(name) : pdfOf(listOnly ? pageOf(c, kind, fixed) : sheetFor(c, kind, fixed), name);
}
/* Station 1 has one form for both, so its older sheet is the attendance with the run report behind it. */
function sheetFor(c, kind, fixed) { const a = pageOf(c, kind, fixed), b = kind === '1' ? pageOf(c, 'f1', fixed) : ''; return b ? a.replace('</body>', '<div style="page-break-before:always">' + b.slice(b.indexOf('>', b.indexOf('<body')) + 1).replace('</body></html>', '') + '</div></body>') : a; }
function formPdf_(c, kind, fixed, listOnly) {
  const slot = FORM_OF(kind), id = slot && store().getProperty(slot); if (!id) return null;
  const m = /^([af]):(.+)$/.exec(kind), x = m ? c.reports[m[2]] : c.stations[kind.slice(-1)], p = m ? x && x.paper : x; if (!p) return null;
  const report = slot === 'FORM_15' || listOnly ? null : p.report || null, all = report ? everybody(c) : p.people.map(q => ({ who: q.who, units: q.unit ? [q.unit] : [] })), w = { date: c.date, number: c.number, cad: c.cad, address: c.address, oic: c.oic, by: m && m[1] === 'f' ? p.writer || p.by : p.by, fixed: !!fixed, tablet: m ? x.tablet : '', people: p.people, all: all, report: report };
  const key = slot + JSON.stringify(w); if (MADE_[key]) return MADE_[key];
  try {
    if (!READ_[slot]) { const f = DriveApp.getFileById(id); if (f.isTrashed()) throw new Error('It is in the trash'); READ_[slot] = f.getBlob().getBytes(); }
    const out = (slot === 'FORM_15' ? fillForm15_ : fillForm14_)(Uint8Array.from(READ_[slot], b => b & 255), w); MADE_[key] = Array.from(out, b => b > 127 ? b - 256 : b); if (store().getProperty('BAD ' + slot)) store().deleteProperty('BAD ' + slot); return MADE_[key];
  } catch (err) { console.error(err); badForm_(slot, String(err && err.message || err)); return null; }
}
/* Told once for each new problem, never once for each call. */
function badForm_(slot, why) {
  if (store().getProperty('BAD ' + slot) === why) return; store().setProperty('BAD ' + slot, why);
  try { const to = memberRows().filter(r => isAdmin(r) && isMail(r[2].toLowerCase())).map(r => r[2].toLowerCase())[0]; if (to) send({ to: to, subject: 'ATLAS cannot use a form: ' + FORM_NAMES[slot], title: 'A company form cannot be used', lead: 'ATLAS could not fill in ' + FORM_NAMES[slot] + '. The older sheet is being printed until this is fixed, so no paper is missing.', facts: [['Form', FORM_NAMES[slot]], ['What went wrong', why]], foot: 'This usually means the form was replaced and a box lost its name, or the file was moved or deleted.' }); } catch (err) { console.error(err); }
}
const formState = () => Object.keys(FORM_NAMES).map(k => FORM_NAMES[k] + ': ' + (!store().getProperty(k) ? 'older sheet, no form chosen' : store().getProperty('BAD ' + k) ? 'PROBLEM, ' + store().getProperty('BAD ' + k) : 'from Drive')).join('. ');
/* Run in the editor to see that each form opens and has every box it needs. Nothing is printed, mailed or kept. */
function checkForms() { Object.keys(FORM_NAMES).forEach(k => { const id = store().getProperty(k); if (!id) { console.log(FORM_NAMES[k] + ': no form chosen'); return; } const t = Date.now(); try { const f = DriveApp.getFileById(id), b = Uint8Array.from(f.getBlob().getBytes(), v => v & 255), w = { date: dayOf(Date.now()), number: 'TEST', address: 'TEST', by: '900 Test Person', people: [{ who: '900 Test Person', unit: 'E461' }], all: [{ who: '900 Test Person', units: ['E461'] }], report: k === 'FORM_15' ? null : { type: '111 Building fire', narrative: 'Test' } }; const o = (k === 'FORM_15' ? fillForm15_ : fillForm14_)(b, w); console.log(FORM_NAMES[k] + ': GOOD, ' + o.length + ' bytes in ' + (Date.now() - t) + ' ms, from ' + f.getName() + ', changed ' + f.getLastUpdated()); } catch (err) { console.log(FORM_NAMES[k] + ': PROBLEM, ' + err.message); } }); }
/* One waiting paper, for the station computer that prints it. And the paper on the screen, before it is filed. */
function jobPaper(q) { const st = stationOf(q), id = callSheet(false), c = st && id && readCalls(id).list.filter(x => x.id === q.call)[0], j = c && (c.jobs || []).filter(x => x.id === q.job && x.at === st)[0]; if (!j) return { ok: true, gone: true }; const b = formPdf_(c, j.kind, j.fixed); return b ? { ok: true, pdf: Utilities.base64Encode(b) } : { ok: true, html: sheetFor(c, j.kind, j.fixed) }; }
function draftPaper(q) {
  const me = stationOf(q), w = q.attend || {}, st = me === '1' && w.station === '2' ? '2' : me; if (!st) return NO('Only a station computer prints.');
  const c = { number: words(w.number, 30), date: words(w.date, 10), cad: words(w.cad, 30), address: words(w.address, 120), oic: words(w.oic, 60), reports: {}, stations: {} }; c.stations[st] = { by: words(w.by, 60), people: crewOf(w.people), report: reportOf(w.report) || undefined }; const b = formPdf_(c, st, false); return b ? { ok: true, pdf: Utilities.base64Encode(b) } : { ok: true, html: sheetFor(c, st, false) };
}
const bareNo = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''), letters_ = s => String(s).normalize('NFD').toLowerCase().replace(/[^a-z]/g, '');

/* Reads what the form offers. Throws if something it needs is missing. */
function readForm_(form) {
  const text = [], pairs = [], ticks = {}, out = { members: {}, free: [], guest: null, head: {} };
  form.getFields().forEach(f => {
    const name = f.getName(), spots = f.acroField.getWidgets().map(w => w.getRectangle());
    if (typeof f.setText === 'function') text.push({ f: f, name: name, x: spots[0].x, y: spots[0].y + spots[0].height / 2 });
    else if (typeof f.getOptions === 'function' && typeof f.select === 'function') { const o = f.getOptions(), app = o.filter(v => /^app/i.test(v))[0], stat = o.filter(v => /^stat/i.test(v))[0]; if (app && stat) pairs.push({ f: f, name: name, app: app, stat: stat, x: spots[0].x, y: spots[0].y + spots[0].height / 2 }); }
    /* Since Rev. 01/2027: two check boxes, "019 Name - App" and "019 Name - Stat", and "OTHER (left) - App 2" for the second line of its kind. */
    else if (typeof f.check === 'function') { const m = /^(.*?)\s*-\s*(App|Stat)\w*\.?\s*(\d*)$/i.exec(name); if (m) { const k = m[1] + '|' + m[3], t = ticks[k] = ticks[k] || { name: m[1] }; t[m[2].toLowerCase()] = f; if (t.x === undefined || spots[0].x < t.x) { t.x = spots[0].x; t.y = spots[0].y + spots[0].height / 2; } } }
  });
  Object.keys(ticks).forEach(k => { const t = ticks[k]; if (t.app && t.stat) pairs.push({ two: true, name: t.name, app: t.app, stat: t.stat, x: t.x, y: t.y }); });
  const take = (k, re, label) => { const i = text.findIndex(t => re.test(t.name)); if (i < 0) throw new Error('The form has no box named "' + label + '"'); out.head[k] = text.splice(i, 1)[0].f; };
  take('date', /^date/i, 'DATE'); take('by', /line number.*complet/i, 'Line Number Completing Form'); take('what', /incident description/i, 'Incident Description');
  const guestNo = text.filter(t => /^line no/i.test(t.name))[0], guestName = text.filter(t => /^name/i.test(t.name))[0];
  pairs.forEach(p => {
    const m = /^\s*([A-Z]{0,3}-?\s?\d{1,4})\s*(?:\(([^)]*)\)|\s([^()]*))?\s*$/i.exec(p.name);
    if (m) { out.members[bareNo(m[1])] = { pair: p, last: letters_(String(m[2] || m[3] || '').split(',')[0]) }; return; }
    const line = text.filter(t => Math.abs(t.y - p.y) < 9 && t.x < p.x).sort((a, b) => b.x - a.x)[0]; if (!line) return;
    if (guestNo && guestName && line === guestName) out.guest = { pair: p, no: guestNo.f, name: guestName.f }; else if (line !== guestNo) out.free.push({ pair: p, text: line.f, x: line.x, y: line.y });
  });
  if (!Object.keys(out.members).length && !out.free.length) throw new Error('The form has no lines for members');
  out.free.sort((a, b) => b.y - a.y || a.x - b.x); return out;
}

/* One way to write in a box. Small type before cut words: if a line is too long it gets smaller, then two lines, then "short" if there is one. */
function pen_(doc, pageOf_) {
  const font = doc.getForm().getDefaultFont(), safe = v => String(v == null ? '' : v).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\n\x20-\x7e\xa1-\xff]/g, '?');
  const lines = (t, size, wide) => { const out = []; String(t).split('\n').forEach(l => { let row = ''; l.split(' ').forEach(w => { while (font.widthOfTextAtSize(w, size) > wide) { let n = w.length - 1; while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > wide) n--; if (row) { out.push(row); row = ''; } out.push(w.slice(0, n)); w = w.slice(n); } const more = row ? row + ' ' + w : w; if (font.widthOfTextAtSize(more, size) > wide) { out.push(row); row = w; } else row = more; }); out.push(row); }); return out; };
  const write = (f, t, size) => {
    if (typeof f.setText !== 'function') { const q = f.acroField.getWidgets()[0].getRectangle(); pageOf_(f).drawText(t.split('\n')[0], { x: q.x + Math.max(1.5, (q.width - font.widthOfTextAtSize(t, size)) / 2), y: q.y + (q.height - size * .7) / 2, size: size, font: font }); return; }
    f.setMaxLength(undefined); f.setText(t); f.setFontSize(size); };
  const put = (f, v, size, short) => {
    if (!f || v == null || v === '') return; const t = safe(v).replace(/\n/g, ' '), r = f.acroField.getWidgets()[0].getRectangle(), wide = r.width - (r.width < 60 ? 5 : 12), need = font.widthOfTextAtSize(t, size), s = size * Math.min(1, wide / need);
    if (s >= 6.5) return write(f, t, s); if (r.height < 17) { if (short && short !== v) return put(f, short, size); return write(f, t, Math.max(4.5, s)); } /* one low line: the short form of the name before tiny type */ for (let n = 6.5; n >= 4; n -= 0.5) { if (n < 6 && short && short !== v) return put(f, short, size); const l = lines(t, n, wide - 2); if (l.length * n * 1.2 <= r.height) { if (typeof f.setText !== 'function') continue; f.enableMultiline(); return write(f, l.join('\n'), n); } } write(f, t, Math.max(4, s));
  };
  return { put: put, lines: lines, safe: safe, write: write };
}
/* An X over a check box. The form's own tick is too small to see on paper. */
function cross_(pg, box) { const q = box.acroField.getWidgets()[0].getRectangle(), d = Math.min(q.width, q.height) * .8, x = q.x + (q.width - d) / 2, y = q.y + (q.height - d) / 2, line = (x1, y1, x2, y2) => pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 1.3 }); line(x, y, x + d, y + d); line(x, y + d, x + d, y); }
/* A finished sheet cannot be typed in again. What the empty boxes leave behind is taken out, so every printer and reader opens it cleanly. */
function seal_(L, doc) {
  doc.getForm().flatten(); const cat = doc.catalog; ['StructTreeRoot', 'MarkInfo', 'AcroForm'].forEach(k => cat.delete(L.PDFName.of(k)));
  doc.getPages().forEach(pg => { const a = pg.node.Annots(); if (a) for (let i = a.size() - 1; i >= 0; i--) if (!doc.context.lookup(a.get(i))) a.remove(i); pg.node.delete(L.PDFName.of('StructParents')); });
}

/* people: [{who: '184 Jason Beim', unit: 'E462', guest: 1}]. Gives back the bytes of the finished sheet. More people than lines makes a second page. */
function fillForm15_(bytes, w) {
  const P = pdfLib_(), L = P.lib, now = P.now, stayed = p => /^Station/.test(p.unit || ''), pages = []; let left = byLineNo(w.people), more = true;
  while (more) {
    const doc = now(L.PDFDocument.load(bytes)), form = doc.getForm(), spot = readForm_(form), had = left.length; let free = spot.free.slice(), guest = spot.guest;
    const put = pen_(doc).put;
    const tick = (pair, p) => { if (!p.unit) return; if (!pair.two) return pair.f.select(stayed(p) ? pair.stat : pair.app); cross_(doc.getPage(0), stayed(p) ? pair.stat : pair.app); }, rest = [];
    put(spot.head.date, usDate(w.date), 11); put(spot.head.by, split(w.by)[0] || w.by, 11); put(spot.head.what, [w.address || (w.cad ? 'CAD ' + w.cad : ''), w.number ? 'Run ' + w.number : ''].filter(Boolean).join('   '), 11);
    left.forEach(p => {
      const n = split(p.who), on = spot.members[bareNo(n[0])];
      if (p.guest && guest) { put(guest.no, n[0], 11); put(guest.name, n[1], 11); tick(guest.pair, p); guest = null; }
      else if (!p.guest && on && (!on.last || letters_(n[1]).indexOf(on.last) >= 0)) tick(on.pair, p); /* the printed name has to be this person: line numbers are given to new members */
      else if (free.length) { const s = free.shift(); put(s.text, n.filter(Boolean).join(' '), 10, n.filter(Boolean).join(' ').split(' ').filter((x, i, l) => !i || i === l.length - 1).join(' ')); tick(s.pair, p); }
      else rest.push(p);
    });
    pages.push(doc); left = rest; more = left.length > 0; if (more && left.length >= had) throw new Error('The form has no written lines, so somebody would be left off');
  }
  const total = pages.length, out = pages[0];
  pages.forEach((doc, i) => {
    const page = doc.getPage(0), note = [w.fixed ? 'CORRECTED' : '', w.tablet ? 'Filed from the field, ' + w.tablet : '', total > 1 ? 'Page ' + (i + 1) + ' of ' + total : ''].filter(Boolean).join('   ');
    if (note) page.drawText(note.replace(/[^\x20-\x7e]/g, '?'), { x: 36, y: page.getHeight() - 26, size: w.fixed ? 13 : 10, font: now(doc.embedFont(L.StandardFonts.HelveticaBold)) });
    seal_(L, doc); if (i) now(out.copyPages(doc, [0])).forEach(p => out.addPage(p));
  });
  return now(out.save({ useObjectStreams: false }));
}

/* FORM 14, the run report. Its boxes are found by name too. Units: the name ATLAS uses first, then the older name on the form. */
const OLD_UNITS = { E461: 'E46-1', E462: 'E46-2', S46: 'SQ46', GAT46: 'G46', CAR461: 'C46-1', CAR462: 'C46-2', CAR463: 'C46-3' };
const FORM14_BOXES = [['number', /^incident n(o|umber)\.?$/i], ['exposure', /^exp(osure)?\b/i], ['date', /^date$/i], ['alarm', /^alarm/i], ['dispatched', /^dispatched/i], ['arrived', /^arrived/i], ['cleared', /^cleared/i], ['service', /^in service/i], ['day', /^(date - )?day$/i], ['month', /^(date - )?mo(nth)?$/i], ['year', /^(date - )?y(ea)?r$/i], ['type', /^situation.*type(?! code$)/i], ['typeCode', /^(situation.*type|type of situation) code$/i], ['actions', /^actions/i], ['use', /^property use(?! code$)/i], ['useCode', /^property use code$/i], ['aidCode', /^aid given/i], ['address', /^incident address/i], ['zip', /^zip/i], ['last', /last name/i], ['first', /^first name/i], ['mi', /^m\.?i\.?$/i], ['phone', /^telephone/i], ['hurtFire', /injuries - fire/i], ['hurtOther', /injuries - other/i], ['deadFire', /fatalities - fire/i], ['deadOther', /fatalities - other/i], ['oic', /^officer in charge/i], ['by', /^report (prepared|by)/i], ['aid', /^aid given/i], ['aidIds', /^mutual aid department ids/i], ['number2', /narrative - incident number/i], ['date2', /^incident number - date/i], ['narrative', /^narrative$/i]];
function fillForm14_(bytes, w) {
  const P = pdfLib_(), L = P.lib, now = P.now, r = w.report || {}, name = x => x ? split(x).filter(Boolean).join(' ') : '', codes = t => String(t || '').split('; ').map(x => x.split(' ')[0]).join('; '), pages = []; let rest = null, lost = [];
  do {
    const doc = now(L.PDFDocument.load(bytes)), form = doc.getForm(), fields = form.getFields(), pen = pen_(doc, f => doc.getPage(where(f))), box = {}, first = !pages.length;
    FORM14_BOXES.forEach(b => { box[b[0]] = fields.filter(f => typeof f.setText === 'function' && b[1].test(f.getName()))[0]; }); if (!box.typeCode) box.typeCode = null; const inOrder = l => l.slice().sort((a, b) => a.getName().localeCompare(b.getName(), 'en', { numeric: true })), ruled = inOrder(fields.filter(f => /^narrative line \d+/i.test(f.getName()))); [['number'], ['date', 'day'], ['type', 'typeCode'], ['address'], ['narrative', 'ruled']].forEach(l => { const k = l[0]; if (!l.some(x => x === 'ruled' ? ruled.length : box[x])) throw new Error('Form 14 has no box for: ' + k); });
    const code = t => String(t || '').split(' ')[0], day = String(w.date).split('-'), v = Object.assign({}, r, box.mi ? {} : { first: [r.first, r.mi].filter(Boolean).join(' ') }, { year: day[0], month: day[1], day: day[2], typeCode: code(r.type), useCode: code(r.use), number: w.number, number2: w.number, date: usDate(w.date), date2: usDate(w.date), address: w.address || (w.cad ? 'CAD ' + w.cad : ''), oic: w.oic, by: w.by }); FORM14_BOXES.forEach(b => { if (b[0] === 'narrative' || b[0] === 'aidCode') return; const f = box[b[0]]; pen.put(f, b[0] === 'aid' && f && f.acroField.getWidgets()[0].getRectangle().width < 60 ? code(v.aid) : v[b[0]], 10, b[0] === 'actions' ? codes(v.actions) : undefined); });
    const many = (re, l) => { const f = inOrder(fields.filter(x => re.test(x.getName()))); l.forEach((t, i) => { if (!f.length) return; if (i < f.length - 1 || l.length <= f.length) { if (f[i]) pen.put(f[i], t, 10); } else if (i === f.length - 1) pen.put(f[i], l.slice(i).join(', '), 10); }); return f.length; };
    many(/^action taken (code )?\d/i, String(r.actions || '').split('; ').filter(Boolean).map(code)); many(/^mutual aid department id \d/i, String(r.aidIds || '').split(/[,;]\s*/).filter(Boolean));
    const usedOn = f => f.acroField.getWidgets()[0].P() || null, where = f => { const ref = usedOn(f), pgs = doc.getPages(); for (let i = 0; i < pgs.length; i++) { if (ref && pgs[i].ref === ref) return i; } const wr = f.acroField.getWidgets()[0].dict; for (let i = 0; i < pgs.length; i++) { const a = pgs[i].node.Annots(); if (a) for (let j = 0; j < a.size(); j++) if (doc.context.lookup(a.get(j)) === wr) return i; } return 0; };
    /* apparatus and people */
    const at = {}; byLineNo(w.all || []).forEach(p => { const k = (p.units || [p.unit])[0]; if (k) { const u = k === 'Station 46' ? 'Station 1' : k; (at[u] = at[u] || []).push(p.who); } });
    const cell = (row, what, nth) => fields.filter(f => { const n = f.getName(), i = n.toLowerCase().indexOf(what); return i > 0 && n.slice(0, i).replace(/^.*Personnel - /i, '').replace(/[\s-]+$/, '').toUpperCase() === row.toUpperCase(); })[nth || 0];
    const order = UNITS_14.concat(Object.keys(at).filter(u => UNITS_14.indexOf(u) < 0)); lost = [];
    order.forEach(u => {
      const l = at[u] || [], x = (r.units || {})[u] || {}; if (!l.length && !x.driver && !x.officer) return; const st = /^Station ([12])$/.exec(u), nth = st ? Number(st[1]) - 1 : 0, row = st ? 'Station' : cell(u, 'crew') ? u : OLD_UNITS[u] || u, each_ = st && fields.some(f => f.getName().indexOf(u + ' - ') === 0), base = each_ ? u : nth && fields.some(f => f.getName().indexOf('Station (2) - ') === 0) ? 'Station (2)' : row, cells = inOrder(fields.filter(f => f.getName().indexOf(base + ' - Crew ') === 0 && /\d$/.test(f.getName()))), crewBox = cells[0] || cell(row, 'crew', nth);
      const crew = l.filter(p => p !== x.driver && p !== x.officer).map(p => split(p)[0] || p); if (!crewBox) { lost.push(u + ': ' + l.map(p => split(p)[0] || p).join(', ')); return; }
      const own = base !== row ? 0 : nth, small = f => f && f.acroField.getWidgets()[0].getRectangle().width < 60, who = (k, x1) => { const f = cell(base, k, own); if (x1) pen.put(f, small(f) ? split(x1)[0] || x1 : name(x1), 10); };
      who('driver', x.driver); who('officer', x.officer); if (cells.length) { crew.slice(0, cells.length).forEach((t, i) => pen.put(cells[i], t, 10)); if (crew.length > cells.length) lost.push(u + ', more: ' + crew.slice(cells.length).join(', ')); } else pen.put(crewBox, (st ? u + ': ' : '') + crew.join(', '), 10); const c = cell(base, 'resp', own); if (c && typeof c.check === 'function') cross_(doc.getPage(where(c)), c);
    });
    const spare = fields.filter(f => /^also responding/i.test(f.getName()))[0]; if (spare && lost.length) { pen.put(spare, 'Also responding: ' + lost.join('.  '), 10); lost = []; }
    ['Vehicle 1', 'Vehicle 2', 'Vehicle 3', 'Equipment'].forEach((n, i) => { const c = (r.cars || [])[i] || {}, f = re => fields.filter(q => q.getName().indexOf(n + ' - ') === 0 && re.test(q.getName()))[0]; pen.put(f(/make/i), c.make, 10); pen.put(f(/plate/i), c.plate, 10); pen.put(f(/details/i), c.info, 10); pen.put(fields.filter(q => q.getName() === n || (n === 'Equipment' && /^equipment info$/i.test(q.getName())))[0], [c.make, c.plate, c.info].filter(Boolean).join(', '), 10); });
    /* A long narrative gets smaller type first, then goes on to another page 2. */
    /* A box, or ruled lines: one row of words on each line, two rows when there is a lot. */
    const spot = box.narrative || ruled[0], nb = spot.acroField.getWidgets()[0].getRectangle(), words_ = pen.safe(r.narrative || ''), fit = s => ruled.length ? ruled.length * (s > 9 || nb.height < 20 ? 1 : 2) : Math.floor((nb.height - 8) / (s * 1.25)), low = ruled.length ? 8.5 : 9; let size = 10, l = rest;
    if (l) size = low; else { l = pen.lines(words_, size, nb.width - 12); if (l.length > fit(size)) { size = low; l = pen.lines(words_, size, nb.width - 12); } }
    const page = l.slice(0, fit(size)); rest = l.slice(fit(size));
    if (ruled.length) { const each = size > 9 || nb.height < 20 ? 1 : 2; ruled.forEach((f, i) => { const t = page.slice(i * each, i * each + each); if (!t.join('').trim()) return; if (each === 2) f.enableMultiline(); pen.write(f, t.join('\n'), size); }); } else { box.narrative.enableMultiline(); pen.write(box.narrative, page.join('\n'), size); }
    const use = {}; fields.forEach(f => { use[where(f)] = 1; }); /* pages with nothing to fill in, like the code lists, are not printed */
    const id = spare ? [] : fields.filter(f => where(f) === 0 && /^mutual aid department id/i.test(f.getName())).map(f => f.acroField.getWidgets()[0].getRectangle()); pages.push({ doc: doc, pen: pen, corner: id.length ? { x: Math.min.apply(null, id.map(q => q.x)), y: Math.min.apply(null, id.map(q => q.y)) - 14 } : null, low: Math.max(7, Math.min.apply(null, fields.filter(f => where(f) === 0).map(f => f.acroField.getWidgets()[0].getRectangle().y)) - 11), keep: Object.keys(use).map(Number).sort().filter(i => w.report ? first || i === where(spot) : i === where(box.number)) /* the attendance alone is the first page */ });
  } while (rest.length && pages.length < 20); if (rest.length) throw new Error('The narrative did not fit');
  const out = now(L.PDFDocument.create()), bold = now(out.embedFont(L.StandardFonts.HelveticaBold)), total = pages.reduce((n, p) => n + p.keep.length, 0); let n = 0; const ascii = t => t.replace(/[^\x20-\x7e]/g, '?');
  pages.forEach(p => { seal_(L, p.doc); now(out.copyPages(p.doc, p.keep)).forEach(pg => {
    out.addPage(pg); n++; const say = [w.fixed ? 'CORRECTED' : '', w.tablet ? 'Filed from the field, ' + w.tablet : '', pages.length > 1 ? 'Sheet ' + n + ' of ' + total : ''].filter(Boolean), also = n === 1 && lost.length ? 'Also responding: ' + lost.join('.  ') : '', k = p.corner;
    /* The new Form 14 has no room along the top. Page 1 has a free corner under the mutual aid boxes, page 2 a free corner beside its title. */
    if (k && n === 1) { let size = 8.5, l = null; do { size -= .5; l = say.concat(also ? p.pen.lines(ascii(also), size, pg.getWidth() - k.x - 26) : []); } while (size > 4.5 && k.y - l.length * size * 1.25 < 20); l.forEach((t, i) => pg.drawText(ascii(t), { x: k.x, y: k.y - i * size * 1.25, size: size, font: bold })); return; }
    if (k) return say.forEach((t, i) => pg.drawText(ascii(t), { x: 20, y: pg.getHeight() - 16 - i * 10, size: 8, font: bold }));
    if (say.length) pg.drawText(ascii(say.join('   ')), { x: 36, y: pg.getHeight() - 17, size: w.fixed ? 12 : 9, font: bold }); if (also) pg.drawText(ascii(also).slice(0, 130), { x: 47, y: 88, size: 9, font: bold });
  }); });
  return now(out.save({ useObjectStreams: false }));
}
