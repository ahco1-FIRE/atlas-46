/* ATLAS 46 receiver. Runs inside Google Apps Script under a company account and files uploads into the locked "ATLAS 46 uploads" shared drive.
   This file is public. The setup code and tablet keys live only in Script Properties, never here.

   WHO MAY USE ATLAS 46: only a device that was activated with a one-time code. Codes are made, and devices are turned off and on, with the
   "ATLAS 46 Master Control" page. It proves itself with a master key. Only the key's fingerprint is kept here, in Script Properties, on a line named
   "master" and a name, like "master Jason". Deleting that line cancels that key.
   Needs the Drive API and Sheets API turned on under Services (already listed in appsscript.json).
   After an update: run check and read the log before deploying.
   The report log is a Google Sheet named "ATLAS 46 report log" at the top of the uploads drive. It is made and kept up to date here.
   Reports expire 60 days after their last change. Run turnOnDeleting or turnOffDeleting to choose whether expired ones go to the Trash or are only marked.
   Approved 26 December 2026, as reported by Lt. Beim: these are working notes, and the RMS holds the official report. To save one, pick Yes under Keep in the log.
   Everything else about access is under ACCESS, near the end of this file. */
const COMPANY = '@ahco1.com'; /* Reports can only be emailed to company addresses. */
const UPLOADS = '0AGwtbw8pIFXLUk9PVA';
const EXPIRE_DAYS = 60;
const NOTES = 'Field notes.pdf';

function doGet() { return reply({ ok: true, message: 'ATLAS 46 receiver is on.' }); }

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.do === 'setup') return reply(link(q));
    if (q.do === 'admin') return reply(admin(q));
    const no = refused(q); if (no) return reply(no); /* every request below comes from a device that is turned on */
    if (q.do === 'hello') return reply(hello(q));
    if (q.do === 'put') return reply(put(q));
    if (q.do === 'mail') return reply(mail(q));
    if (q.do === 'log') return reply(log(q));
    if (q.do === 'rename') return reply(rename(q));
    if (q.do === 'roster') return reply(roster(q));
    if (q.do === 'pin') return reply(pin(q));
    if (q.do === 'pinphoto') return reply(pinPhoto(q));
    if (q.do === 'plans' || q.do === 'plan') return reply(plans(q));
    return reply({ ok: false, why: 'server', message: 'Unknown request.' });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, why: 'server', message: 'The company Drive had a problem.' });
  }
}

const reply = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const hash = v => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
const clean = (s, n) => String(s || '').replace(/[^\w .,()-]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

function folderFor(name) {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const top = DriveApp.getFolderById(UPLOADS), found = top.getFoldersByName(name);
    while (found.hasNext()) { const f = found.next(); if (!f.isTrashed()) return f; }
    return top.createFolder(name);
  } finally { lock.releaseLock(); }
}

/* Which tablet is asking? A key that was deleted or never given gets nothing. */
function tabletFor(q) {
  const p = PropertiesService.getScriptProperties(), slot = 'tablet ' + hash(String(q.key)), saved = p.getProperty(slot);
  if (!saved) return null;
  const tablet = JSON.parse(saved);
  let folder = null;
  try { folder = DriveApp.getFolderById(tablet.folder); if (folder.isTrashed()) folder = null; } catch (err) { folder = null; }
  if (!folder) { folder = folderFor(tablet.name); tablet.folder = folder.getId(); p.setProperty(slot, JSON.stringify(tablet)); }
  return folder;
}
const isId = s => /^[0-9a-f-]{36}$/.test(String(s));

/* Each report has its own folder inside its tablet's folder. The folder is renamed when the case number is added. */
function reportFolder(parent, want) {
  const p = PropertiesService.getScriptProperties(), slot = 'report ' + parent.getId() + ' ' + want.id, id = p.getProperty(slot), name = clean(want.name, 100) || 'Report';
  let folder = null;
  if (id) try { folder = DriveApp.getFolderById(id); if (folder.isTrashed()) folder = null; } catch (err) { folder = null; }
  if (!folder) { folder = parent.createFolder(name); p.setProperty(slot, folder.getId()); }
  else if (folder.getName() !== name) folder.setName(name);
  return folder;
}

/* The finished notes in a folder, whichever name they have. */
function notesIn(folder, name) { const now = folder.getFilesByName(name); return now.hasNext() || name !== NOTES ? now : folder.getFilesByName('Report.pdf'); }

function put(q) {
  const tablet = tabletFor(q);
  if (!tablet) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  /* Called Report.pdf until version 1.9. A tablet that has not updated yet still sends that name, and older folders still hold it. */
  const name = q.folder && q.name === 'Report.pdf' ? NOTES : clean(q.name, 150), bytes = Utilities.base64Decode(q.data);
  if (!name || !isId(q.id) || (q.folder && !isId(q.folder.id))) return { ok: false, why: 'server', message: 'The entry was not complete.' };
  if (hash(bytes) !== q.sha) return { ok: false, why: 'server', message: 'The upload was damaged on the way.' };

  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const folder = q.folder ? reportFolder(tablet, q.folder) : tablet;
    /* If the tablet lost signal before it heard "arrived", it sends again. Never file the same thing twice. */
    const mark = 'ATLAS 46 entry ' + q.id + ' fingerprint ' + q.sha, same = notesIn(folder, name);
    const blob = Utilities.newBlob(bytes, clean(String(q.mime).replace('/', '_'), 60).replace('_', '/') || 'application/octet-stream', name);
    let file = null;
    while (same.hasNext() && !file) {
      const f = same.next();
      if (f.isTrashed()) continue;
      if (f.getDescription() === mark || hash(f.getBlob().getBytes()) === q.sha) return { ok: true, sha: q.sha, again: true };
      if (q.replace) file = f;
    }
    if (file && file.getName() !== name) file.setName(name);
    if (file) Drive.Files.update({}, file.getId(), blob, { supportsAllDrives: true });
    else file = folder.createFile(blob);
    /* Read it back out of Drive. Only a matching copy lets the tablet clear its own. */
    const back = hash(DriveApp.getFileById(file.getId()).getBlob().getBytes());
    if (back === q.sha) file.setDescription(mark);
    return { ok: true, sha: back };
  } finally { lock.releaseLock(); }
}

/* The active member list, sent only to linked tablets. It is a Google Sheet named "ATLAS 46 active members" at the top of the uploads drive:
   row 1 is headings, column A is the line number, B is the name, C is the company email, D says Yes for a line officer. Nothing else on the sheet is ever sent. */
function roster(q) {
  if (!tabletFor(q)) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  try { sweep(); } catch (err) { console.error(err); } /* tablets ask for names about once an hour, which is a handy time to do the daily check */
  const list = members(q.mail === true);
  return list ? { ok: true, list: list } : { ok: false, why: 'server', message: 'There is no member list yet.' };
}

/* The preplan directory, sent only to linked tablets. It is a folder named "ATLAS 46 preplans" at the top of the uploads drive, made by tools/preplans.py.
   manifest.json in it lists every file and its fingerprint. Only files on that list are ever sent. */
function plans(q) {
  if (!tabletFor(q)) return { ok: false, why: 'key', message: 'This tablet is not allowed to see preplans.' };
  const live = found => { while (found.hasNext()) { const f = found.next(); if (!f.isTrashed()) return f; } return null; };
  const folder = live(DriveApp.getFolderById(UPLOADS).getFoldersByName('ATLAS 46 preplans')), list = folder && live(folder.getFilesByName('manifest.json'));
  if (!list) return { ok: true, files: [], pins: pinList() };
  const files = JSON.parse(list.getBlob().getDataAsString()).files;
  if (q.do === 'plans') return { ok: true, files: files, pins: pinList() };
  const want = files.filter(f => f.name === q.name)[0], file = want && live(folder.getFilesByName(want.name));
  if (!file) return { ok: false, why: 'server', message: 'That preplan file is not in Drive.' };
  return { ok: true, name: want.name, data: Utilities.base64Encode(file.getBlob().getBytes()) };
}
/* Pins officers add with a tablet. Each one is a line in a sheet. A person can set Status to Checked or Remove, and every tablet follows. Nothing is ever deleted by the tablets. */
const PINS = 'ATLAS 46 map additions', PIN_HEADS = ['Status', 'Date', 'What', 'Note', 'Address', 'Near', 'Flow', 'Added by', 'Tablet', 'Photo', 'Map link', 'Latitude', 'Longitude', 'Position', 'Pin ID'];
const PIN_KINDS = ['Hydrant', 'Fill site', 'Helicopter Landing Zone', 'Knox Box', 'FDC', 'Fire Alarm Control Panel', 'Gas Shutoff Valve', 'Floor and Roof Truss Construction', 'Solar Panel', 'Hazard', 'Locked Access Point', 'Something else'];
function pinSheet(make) {
  const p = PropertiesService.getScriptProperties(), known = p.getProperty('PIN_SHEET');
  if (known) try { if (!DriveApp.getFileById(known).isTrashed()) return known; } catch (err) { /* looked for again below */ }
  const found = DriveApp.getFolderById(UPLOADS).getFilesByName(PINS); let id = null;
  while (found.hasNext() && !id) { const f = found.next(); if (!f.isTrashed()) id = f.getId(); }
  if (!id && !make) return null;
  if (!id) {
    id = Drive.Files.create({ name: PINS, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [UPLOADS] }, null, { supportsAllDrives: true }).id;
    const tab = tabOf(id).sheetId, all = { sheetId: tab, startColumnIndex: 0, endColumnIndex: PIN_HEADS.length }, wide = [110, 100, 190, 300, 240, 260, 190, 160, 120, 260, 260, 100, 100, 200, 110];
    Sheets.Spreadsheets.Values.update({ values: [PIN_HEADS] }, id, tabName(id) + 'A1:' + A1(PIN_HEADS.length - 1) + '1', { valueInputOption: 'RAW' });
    Sheets.Spreadsheets.batchUpdate({ requests: [
      { updateSheetProperties: { properties: { sheetId: tab, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } },
      { repeatCell: { range: all, cell: { userEnteredFormat: { wrapStrategy: 'WRAP', verticalAlignment: 'MIDDLE', textFormat: { fontFamily: 'Arial', fontSize: 10 } } }, fields: 'userEnteredFormat(wrapStrategy,verticalAlignment,textFormat)' } },
      { repeatCell: { range: { sheetId: tab, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: PIN_HEADS.length }, cell: { userEnteredFormat: { backgroundColor: { red: .7, green: .07, blue: .1 }, textFormat: { fontFamily: 'Arial', fontSize: 10, bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } } } }, fields: 'userEnteredFormat(backgroundColor,textFormat)' } },
      { setDataValidation: { range: { sheetId: tab, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: 1 }, rule: { condition: { type: 'ONE_OF_LIST', values: [{ userEnteredValue: 'Checked' }, { userEnteredValue: 'Remove' }] }, showCustomUi: true, strict: false } } },
    ].concat(wide.map((w, n) => ({ updateDimensionProperties: { range: { sheetId: tab, dimension: 'COLUMNS', startIndex: n, endIndex: n + 1 }, properties: { pixelSize: w }, fields: 'pixelSize' } }))) }, id);
  }
  p.setProperty('PIN_SHEET', id); return id;
}
function readPins(id) {
  const all = Sheets.Spreadsheets.Values.get(id, tabName(id) + 'A1:AZ6000', { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [], top = all[0] || [], at = {};
  top.forEach((h, n) => { if (h && !(h in at)) at[h] = n; }); const lost = PIN_HEADS.filter(h => !(h in at)); if (lost.length) throw new Error('The map additions sheet is missing the column ' + lost.join(', '));
  return { at: at, next: all.length + 1, rows: all.slice(1).map((r, n) => { const o = { row: n + 2 }; PIN_HEADS.forEach(h => { o[h] = r[at[h]] == null ? '' : r[at[h]]; }); return o; }).filter(o => o['Pin ID']) };
}
function pinList() {
  try {
    const id = pinSheet(false); if (!id) return [];
    return readPins(id).rows.map(r => /^remove/i.test(r['Status']) ? { id: r['Pin ID'], gone: true } : { id: r['Pin ID'], checked: /^checked/i.test(r['Status']), date: String(r['Date']), kind: r['What'], note: String(r['Note']), address: String(r['Address']), near: String(r['Near']), flow: String(r['Flow']), by: String(r['Added by']), tablet: String(r['Tablet']), photo: !!photoId(r['Photo']), lat: Number(r['Latitude']), lng: Number(r['Longitude']) }).filter(p => p.gone || (PIN_KINDS.indexOf(p.kind) >= 0 && p.lat && p.lng));
  } catch (err) { console.error(err); return null; } /* the tablet keeps the pins it has */
}
const photoId = v => (/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{10,})/.exec(String(v || '')) || [])[1] || '';
/* The photo on one pin, for the other tablets. Only a picture that is on the list, and not on a pin somebody took off. */
function pinPhoto(q) {
  if (!tabletFor(q)) return { ok: false, why: 'key', message: 'This tablet is not allowed to see map photos.' };
  const id = isId(q.id) && pinSheet(false), row = id && readPins(id).rows.filter(r => r['Pin ID'] === q.id && !/^remove/i.test(r['Status']))[0], at = row && photoId(row['Photo']);
  if (!at) return { ok: false, why: 'server', message: 'That pin has no photo.' };
  const file = DriveApp.getFileById(at), mime = String(file.getMimeType()); if (file.isTrashed() || !/^image\//.test(mime) || file.getSize() > 31457280) return { ok: false, why: 'server', message: 'That photo cannot be sent.' };
  return { ok: true, id: q.id, mime: mime, data: Utilities.base64Encode(file.getBlob().getBytes()) };
}
function pin(q) {
  const tablet = tabletFor(q), w = q.pin || {}; if (!tablet) return { ok: false, why: 'key', message: 'This tablet is not allowed to add to the map.' };
  if (!isId(q.id) || (!w.gone && (PIN_KINDS.indexOf(w.kind) < 0 || !(w.lat > 38 && w.lat < 42) || !(w.lng > -76 && w.lng < -73)))) return { ok: false, why: 'server', message: 'The pin was not complete.' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const id = pinSheet(!w.gone); if (!id) return { ok: true };
    const book = readPins(id), had = book.rows.filter(r => r['Pin ID'] === q.id)[0], tab = tabName(id), cell = h => tab + A1(book.at[h]);
    if (w.gone) { if (had && String(had['Tablet']) === tablet.getName()) Sheets.Spreadsheets.Values.update({ values: [['Remove']] }, id, cell('Status') + had.row, { valueInputOption: 'RAW' }); return { ok: true }; }
    if (had) return { ok: true, again: true };
    const size = (tabOf(id).gridProperties || { rowCount: 1e9 }).rowCount; if (book.next > size) Sheets.Spreadsheets.batchUpdate({ requests: [{ appendDimension: { sheetId: tabOf(id).sheetId, dimension: 'ROWS', length: 500 } }] }, id);
    const photo = w.photo ? tablet.getFilesByName(clean(w.photo, 150)) : null;
    const v = { 'Status': '', 'Date': words(w.date, 10), 'What': w.kind, 'Note': words(w.note, 300), 'Address': words(w.address, 120), 'Near': words(w.near, 160), 'Flow': words(w.flow, 60), 'Added by': words(w.by, 60), 'Tablet': tablet.getName(), 'Photo': photo && photo.hasNext() ? photo.next().getUrl() : '', 'Map link': 'https://www.google.com/maps?q=' + Number(w.lat) + ',' + Number(w.lng), 'Latitude': Number(w.lat), 'Longitude': Number(w.lng), 'Position': words(w.how, 80), 'Pin ID': q.id };
    Sheets.Spreadsheets.Values.batchUpdate({ valueInputOption: 'RAW', data: PIN_HEADS.map(h => ({ range: cell(h) + book.next, values: [[v[h]]] })) }, id);
    return { ok: true };
  } finally { lock.releaseLock(); }
}
function members(mail) {
  const found = DriveApp.getFolderById(UPLOADS).getFilesByName('ATLAS 46 active members');
  while (found.hasNext()) {
    const f = found.next(); if (f.isTrashed()) continue;
    const rows = Sheets.Spreadsheets.Values.get(f.getId(), 'A2:D300').values || [];
    return rows.map(r => (mail ? [r[0], r[1], r[2], r[3]] : [r[0], r[1]]).map(x => String(x == null ? '' : x).trim().slice(0, 60))).filter(r => r[1]);
  }
  return null;
}

/* ---- the report log: one line for every report from every tablet, so nobody has to know which tablet made it.
   Columns are found by their titles, so people may sort, filter, move or add columns. Do not rename a title. "Filed in RMS", "Keep" and "Notes" belong to people and are never written here. ---- */
const LOG = 'ATLAS 46 report log', TOP = 4, HEADS = ['Date', 'AHCO Call #', 'CAD #', 'Address', 'Type of call', 'Officer in charge', 'Needs attention', 'Filed in RMS', 'Keep', 'Notes', 'Folder', 'Written by', 'People', 'Photos', 'Tablet', 'Last change', 'Deletes on', 'Report ID'];
const OLD = { 'Needs attention': 'Check', 'Keep': 'Keep (type Yes)', 'Deletes on': 'Expires' }, WIDE = [105, 120, 110, 260, 250, 180, 270, 105, 80, 260, 110, 180, 75, 75, 170, 115, 115, 110], DAYS = ['Date', 'Last change', 'Deletes on'];
const SELF = '00000000-0000-4000-8000-000000000046'; /* the line the self-check used to leave */
const A1 = n => (n > 25 ? String.fromCharCode(64 + Math.floor(n / 26)) : '') + String.fromCharCode(65 + n % 26);
/* Real dates, so the sheet can sort and filter by month. Google counts days from December 30, 1899. */
const serial = d => /^\d{4}-\d\d-\d\d$/.test(d) ? Math.round(Date.parse(d + 'T00:00:00Z') / 864e5) + 25569 : d, undate = v => typeof v === 'number' ? new Date((v - 25569) * 864e5).toISOString().slice(0, 10) : String(v == null ? '' : v);
function logSheet() {
  const p = PropertiesService.getScriptProperties(), known = p.getProperty('LOG_SHEET');
  if (known && p.getProperty('LOG_LOOK') === '2') try { if (!DriveApp.getFileById(known).isTrashed()) return known; } catch (err) { /* made again below */ }
  const found = DriveApp.getFolderById(UPLOADS).getFilesByName(LOG); let id = null;
  while (found.hasNext() && !id) { const f = found.next(); if (!f.isTrashed()) id = f.getId(); }
  if (!id) id = Drive.Files.create({ name: LOG, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [UPLOADS] }, null, { supportsAllDrives: true }).id;
  dress(id); p.setProperty('LOG_SHEET', id); p.setProperty('LOG_LOOK', '2'); return id;
}
const tabOf = id => { const all = Sheets.Spreadsheets.get(id).sheets; return (all.filter(s => s.properties.title === 'Reports')[0] || all[0]).properties; };
const tabName = id => "'" + String(tabOf(id).title || 'Reports').replace(/'/g, "''") + "'!";
/* Everything on the sheet: where each column is now, and each line as { row, 'Date': ..., ... }. */
function readLog(id, older) {
  const tab = tabName(id), all = Sheets.Spreadsheets.Values.get(id, tab + 'A1:AZ6000', { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [];
  const top = all.findIndex(r => r.indexOf('Report ID') >= 0), at = {}; if (top < 0) throw new Error('The report log has lost its title row.');
  all[top].forEach((h, n) => { if (h && !(h in at)) at[h] = n; });
  const lost = HEADS.filter(h => !(h in at) && !(OLD[h] in at)); if (lost.length && !older) throw new Error('The report log is missing the column ' + lost.join(', '));
  const rows = all.slice(top + 1).map((r, n) => { const o = { row: top + 2 + n }; HEADS.forEach(h => { const v = r[h in at ? at[h] : at[OLD[h]]]; o[h] = DAYS.indexOf(h) >= 0 ? undate(v) : String(v == null ? '' : v); }); return o; }).filter(o => HEADS.some(h => o[h]));
  return { tab: tab, at: at, rows: rows };
}
/* Writes only the cells named, so what people typed anywhere else on the line stays. RAW keeps words as words: a cell that starts with = can never run as a formula. */
function writeLog(id, log, row, facts) {
  Sheets.Spreadsheets.Values.batchUpdate({ valueInputOption: 'RAW', data: Object.keys(facts).map(h => ({ range: log.tab + A1(log.at[h]) + row, values: [[DAYS.indexOf(h) >= 0 ? serial(facts[h]) : facts[h]]] })) }, id);
}
const dayOf = t => Utilities.formatDate(new Date(t), 'America/New_York', 'yyyy-MM-dd');
/* "26-00999", "26 999" and "26-999" are the same call. A bare "999" gets the year of the call. */
const callKey = s => String(s || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).map(x => x.replace(/^0+(?=.)/, '')).join('-');
const words = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const count = v => /^\d{1,5}$/.test(String(v)) ? Number(v) : '', yes = v => /^(y|true)/i.test(String(v).trim());

/* The look of the sheet. Runs once, when the sheet is made or when this version first meets an older one. Lines already there are carried over. */
function dress(id) {
  const had = Sheets.Spreadsheets.Values.get(id, tabName(id) + 'A1:AZ6000', { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [], rows = had.length ? readLog(id, true).rows.filter(o => o['Report ID'] !== SELF) : [];
  const book = Sheets.Spreadsheets.get(id), sheet = book.sheets.filter(s => s.properties.title === 'Reports')[0] || book.sheets[0], tab = sheet.properties.sheetId, old = book.sheets.filter(s => s.properties.title === 'Overview')[0], N = HEADS.length, col = h => HEADS.indexOf(h), L = h => 'Reports!$' + A1(col(h)) + '$' + (TOP + 1) + ':$' + A1(col(h));
  const rgb = x => ({ red: parseInt(x.slice(0, 2), 16) / 255, green: parseInt(x.slice(2, 4), 16) / 255, blue: parseInt(x.slice(4), 16) / 255 }), ink = rgb('12181C'), white = rgb('FFFFFF'), red = rgb('B3131B'), soft = rgb('5B6770'), line = rgb('D5DADD'), pale = rgb('F4F6F7'), amber = rgb('FFF1D6');
  const area = (r, r2, c, c2, s) => { const o = { sheetId: s == null ? tab : s, startRowIndex: r, startColumnIndex: c, endColumnIndex: c2 }; if (r2) o.endRowIndex = r2; return o; };
  const fmt = (range, f, fields) => ({ repeatCell: { range: range, cell: { userEnteredFormat: f }, fields: fields.split(' ').map(x => 'userEnteredFormat.' + x).join(',') } });
  const type = (size, bold, color) => ({ fontFamily: 'Arial', fontSize: size, bold: bold, foregroundColor: color }), all = 'backgroundColor textFormat verticalAlignment wrapStrategy horizontalAlignment padding';
  const first = [];
  if (sheet.basicFilter) first.push({ clearBasicFilter: { sheetId: tab } });
  if (sheet.properties.gridProperties && sheet.properties.gridProperties.columnCount < N) first.push({ appendDimension: { sheetId: tab, dimension: 'COLUMNS', length: N - sheet.properties.gridProperties.columnCount } });
  (sheet.protectedRanges || []).forEach(x => first.push({ deleteProtectedRange: { protectedRangeId: x.protectedRangeId } }));
  (sheet.conditionalFormats || []).forEach(() => first.push({ deleteConditionalFormatRule: { sheetId: tab, index: 0 } }));
  first.push({ updateSheetProperties: { properties: { sheetId: tab, title: 'Reports', tabColor: red, gridProperties: { frozenRowCount: TOP, hideGridlines: true } }, fields: 'title,tabColor,gridProperties.frozenRowCount,gridProperties.hideGridlines' } });
  if (old) first.push({ deleteSheet: { sheetId: old.properties.sheetId } });
  Sheets.Spreadsheets.batchUpdate({ requests: first }, id);
  const body = rows.map(o => HEADS.map(h => DAYS.indexOf(h) >= 0 ? serial(o[h]) : h === 'People' || h === 'Photos' ? count(o[h]) : o[h]));
  Sheets.Spreadsheets.Values.clear({}, id, 'Reports!A1:AZ6000');
  Sheets.Spreadsheets.Values.update({ values: [['ATLAS 46 REPORT LOG'], ['Annandale Hose Company No. 1. Field notes only. This is not an official report. The official report is the one in the RMS.'], ['White columns fill themselves in. The three shaded columns are yours: Filed in RMS, Keep (saves a report from the 60-day delete) and Notes.'], HEADS].concat(body) }, id, 'Reports!A1:' + A1(N - 1) + (TOP + body.length), { valueInputOption: 'RAW' });
  const mine = col('Filed in RMS'), R = [
    fmt(area(0, null, 0, N), { backgroundColor: white, textFormat: type(10, false, ink), verticalAlignment: 'MIDDLE', wrapStrategy: 'WRAP', horizontalAlignment: 'LEFT', padding: { left: 8, right: 8, top: 5, bottom: 5 } }, all),
    fmt(area(0, 3, 0, N), { backgroundColor: ink, wrapStrategy: 'OVERFLOW_CELL' }, 'backgroundColor wrapStrategy'),
    fmt(area(0, 1, 0, N), { textFormat: type(18, true, white) }, 'textFormat'), fmt(area(1, 2, 0, N), { textFormat: type(10, true, rgb('FFB84D')) }, 'textFormat'), fmt(area(2, 3, 0, N), { textFormat: type(10, false, rgb('C9D1D6')) }, 'textFormat'),
    fmt(area(3, 4, 0, N), { backgroundColor: red, textFormat: type(10, true, white) }, 'backgroundColor textFormat'),
    fmt(area(TOP, null, mine, mine + 3), { backgroundColor: pale }, 'backgroundColor'),
    fmt(area(TOP, null, 1, 2), { textFormat: type(11, true, ink) }, 'textFormat'),
    { updateBorders: { range: area(TOP, null, 0, N), innerHorizontal: { style: 'SOLID', color: line }, bottom: { style: 'SOLID', color: line } } },
    { setBasicFilter: { filter: { range: area(3, null, 0, N) } } },
    { updateDimensionProperties: { range: { sheetId: tab, dimension: 'ROWS', startIndex: 0, endIndex: 1 }, properties: { pixelSize: 44 }, fields: 'pixelSize' } },
    { updateDimensionProperties: { range: { sheetId: tab, dimension: 'ROWS', startIndex: 3, endIndex: 4 }, properties: { pixelSize: 40 }, fields: 'pixelSize' } },
    { updateDimensionProperties: { range: { sheetId: tab, dimension: 'COLUMNS', startIndex: N - 1, endIndex: N }, properties: { hiddenByUser: true }, fields: 'hiddenByUser' } },
    { addProtectedRange: { protectedRange: { range: area(3, 4, 0, N), warningOnly: true, description: 'ATLAS 46 finds its columns by these titles. You can move columns, but do not rename them.' } } },
    { addConditionalFormatRule: { index: 0, rule: { ranges: [area(TOP, null, 0, N)], booleanRule: { condition: { type: 'CUSTOM_FORMULA', values: [{ userEnteredValue: '=LEFT($' + A1(col('Needs attention')) + (TOP + 1) + ',7)="Deleted"' }] }, format: { textFormat: { foregroundColor: rgb('9AA4AA'), strikethrough: false } } } } } },
    { addConditionalFormatRule: { index: 1, rule: { ranges: [area(TOP, null, col('Needs attention'), col('Needs attention') + 1)], booleanRule: { condition: { type: 'NOT_BLANK' }, format: { backgroundColor: amber, textFormat: { bold: true, foregroundColor: rgb('7A4A00') } } } } } },
    { addConditionalFormatRule: { index: 2, rule: { ranges: [area(TOP, null, mine, mine + 2)], booleanRule: { condition: { type: 'TEXT_EQ', values: [{ userEnteredValue: 'Yes' }] }, format: { backgroundColor: rgb('D9F2E1'), textFormat: { bold: true, foregroundColor: rgb('10602F') } } } } } },
    { setDataValidation: { range: area(TOP, null, mine, mine + 2), rule: { condition: { type: 'ONE_OF_LIST', values: [{ userEnteredValue: 'Yes' }] }, showCustomUi: true, strict: false } } },
  ];
  WIDE.forEach((w, n) => R.push({ updateDimensionProperties: { range: { sheetId: tab, dimension: 'COLUMNS', startIndex: n, endIndex: n + 1 }, properties: { pixelSize: w }, fields: 'pixelSize' } }));
  DAYS.forEach(h => R.push(fmt(area(TOP, null, col(h), col(h) + 1), { numberFormat: { type: 'DATE', pattern: 'mmm d, yyyy' } }, 'numberFormat')));
  ['People', 'Photos', 'Filed in RMS', 'Keep'].forEach(h => R.push(fmt(area(3, null, col(h), col(h) + 1), { horizontalAlignment: 'CENTER' }, 'horizontalAlignment')));
  /* The Overview tab: numbers that work themselves out. */
  const O = 46, cell = (v, f) => ({ userEnteredValue: typeof v === 'number' ? { numberValue: v } : v[0] === '=' ? { formulaValue: v } : { stringValue: v }, userEnteredFormat: f }), live = '(' + L('Report ID') + '<>"")*(LEFT(' + L('Needs attention') + ',7)<>"Deleted")*(' + L('Date') + '<>"SELF TEST")', real = '(' + L('Report ID') + '<>"")*ISNUMBER(' + L('Date') + ')';
  const big = { textFormat: type(26, true, ink), horizontalAlignment: 'LEFT', numberFormat: { type: 'NUMBER', pattern: '0' } }, small = { textFormat: type(10, false, soft), wrapStrategy: 'WRAP', verticalAlignment: 'TOP' }, h2 = { textFormat: type(13, true, ink) };
  const put = (r, c, list) => ({ updateCells: { start: { sheetId: O, rowIndex: r, columnIndex: c }, rows: list.map(x => ({ values: x })), fields: 'userEnteredValue,userEnteredFormat' } });
  R.push({ addSheet: { properties: { sheetId: O, title: 'Overview', index: 1, tabColor: ink, gridProperties: { rowCount: 60, columnCount: 10, hideGridlines: true } } } },
    fmt(area(0, 60, 0, 10, O), { backgroundColor: white, textFormat: type(10, false, ink) }, 'backgroundColor textFormat'), fmt(area(0, 2, 0, 10, O), { backgroundColor: ink }, 'backgroundColor'),
    put(0, 0, [[cell('OVERVIEW', { backgroundColor: ink, textFormat: type(18, true, white) })], [cell('Counts from the Reports tab. It updates by itself. ATLAS 46 field notes only, not the official call count.', { backgroundColor: ink, textFormat: type(10, true, rgb('FFB84D')) })]]),
    put(3, 0, [[cell('=SUMPRODUCT(' + real + ')', big), cell('=SUMPRODUCT(' + live + '*(LEFT(' + L('Filed in RMS') + ',1)<>"Y"))', big), cell('=SUMPRODUCT(' + live + '*(' + L('Needs attention') + '<>""))', big), cell('=SUMPRODUCT(' + live + '*(' + L('AHCO Call #') + '=""))', big)],
      [cell('Reports made', small), cell('Not marked as filed in the RMS', small), cell('Need attention', small), cell('No AHCO call number yet', small)]]),
    put(7, 0, [[cell('Calls by month', h2)]]), put(8, 0, [[cell('=IFERROR(QUERY({ARRAYFORMULA(IF(ISNUMBER(' + L('Date') + '),TEXT(' + L('Date') + ',"yyyy-mm"),"")),' + L('Report ID') + '},"select Col1, count(Col2) where Col1 <> \'\' group by Col1 order by Col1 desc limit 12 label Col1 \'Month\', count(Col2) \'Reports\'",0),"No reports yet")', {})]]),
    put(7, 3, [[cell('Calls by type', h2)]]), put(8, 3, [[cell('=IFERROR(QUERY({' + L('Type of call') + ',' + L('Report ID') + ',ARRAYFORMULA(IF(ISNUMBER(' + L('Date') + '),1,0))},"select Col1, count(Col2) where Col1 <> \'\' and Col3 = 1 group by Col1 order by count(Col2) desc limit 20 label Col1 \'Type\', count(Col2) \'Reports\'",0),"No reports yet")', {})]]),
    fmt(area(8, 9, 0, 2, O), { textFormat: type(10, true, soft) }, 'textFormat'), fmt(area(8, 9, 3, 5, O), { textFormat: type(10, true, soft) }, 'textFormat'));
  [190, 190, 190, 330, 90].forEach((w, n) => R.push({ updateDimensionProperties: { range: { sheetId: O, dimension: 'COLUMNS', startIndex: n, endIndex: n + 1 }, properties: { pixelSize: w }, fields: 'pixelSize' } }));
  Sheets.Spreadsheets.batchUpdate({ requests: R }, id);
  const log = readLog(id); log.rows.forEach(o => folderLink(id, log, o.row, o['Folder']));
}
/* "Open folder" instead of a long address. Only a Drive address made by Google is ever turned into a link. */
function folderLink(id, log, row, url) {
  if (!/^https:\/\/drive\.google\.com\/[\w\/?=.&-]+$/.test(url)) return;
  Sheets.Spreadsheets.Values.update({ values: [['=HYPERLINK("' + url + '","Open folder")']] }, id, log.tab + A1(log.at['Folder']) + row, { valueInputOption: 'USER_ENTERED' });
}

function log(q) {
  const tablet = tabletFor(q), r = q.report || {};
  if (!tablet) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  if (!q.folder || !isId(q.folder.id)) return { ok: false, why: 'server', message: 'The entry was not complete.' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const folder = reportFolder(tablet, q.folder), id = logSheet(), book = readLog(id), had = book.rows.filter(x => x['Report ID'] === q.folder.id)[0];
    const facts = { 'Date': words(r.date, 10), 'AHCO Call #': words(r.number, 30), 'CAD #': words(r.cad, 30), 'Address': words(r.address, 120), 'Type of call': words(r.type, 160), 'Officer in charge': words(r.by, 60), 'Written by': words(r.writer, 60), 'People': count(r.people), 'Photos': count(r.photos),
      'Tablet': words(tablet.getName() + (r.tablet ? ' ' + r.tablet : ''), 60), 'Last change': dayOf(Date.now()), 'Deletes on': dayOf(Date.now() + EXPIRE_DAYS * 864e5), 'Needs attention': '', 'Report ID': q.folder.id };
    const row = had ? had.row : book.rows.reduce((m, x) => Math.max(m, x.row), TOP) + 1;
    if (!had && row > (tabOf(id).gridProperties || { rowCount: 1e9 }).rowCount) Sheets.Spreadsheets.batchUpdate({ requests: [{ appendDimension: { sheetId: tabOf(id).sheetId, dimension: 'ROWS', length: 500 } }] }, id);
    writeLog(id, book, row, facts); folderLink(id, book, row, folder.getUrl());
    checks(id, readLog(id));
    return { ok: true };
  } finally { lock.releaseLock(); }
}
/* What needs a person: two reports for one call, no number, nobody on it, and reports past their date. */
function checks(id, book) {
  const rows = book.rows, today = dayOf(Date.now()), gone = r => /^Deleted/.test(r['Needs attention']), groups = {};
  rows.forEach((r, n) => { if (!gone(r)) for (const [kind, c] of [['A', 'AHCO Call #'], ['C', 'CAD #']]) { let k = callKey(r[c]); if (k && kind === 'A' && /^\d{1,4}$/.test(k)) k = r['Date'].slice(2, 4) + '-' + k; if (k) (groups[kind + k] = groups[kind + k] || new Set()).add(n); } });
  rows.forEach((r, n) => {
    if (gone(r) || !isId(r['Report ID']) || r['Date'] === 'SELF TEST') return;
    const same = new Set(); Object.keys(groups).forEach(k => { if (groups[k].has(n)) groups[k].forEach(m => { if (m !== n) same.add(m); }); });
    const out = []; if (same.size) out.push('SAME CALL as ' + [...same].sort((a, b) => a - b).map(m => 'report ' + rows[m]['Report ID'].slice(0, 8).toUpperCase() + ' from ' + rows[m]['Tablet']).join(', '));
    if (!r['AHCO Call #']) out.push('No AHCO number'); if (r['People'] === '0') out.push('Nobody on attendance');
    if (r['Deletes on'] && r['Deletes on'] <= today) out.push(yes(r['Keep']) ? 'Past ' + EXPIRE_DAYS + ' days, being kept' : 'EXPIRED');
    const say = out.join('. '); if (say !== r['Needs attention']) { writeLog(id, book, r.row, { 'Needs attention': say }); r['Needs attention'] = say; }
  });
}
/* Once a day: mark what has expired. Deletes only if the switch is on, only folders this receiver made for that report, and only into the Trash, where Google keeps them 30 more days. */
function sweep() {
  const p = PropertiesService.getScriptProperties(), today = dayOf(Date.now());
  if (p.getProperty('SWEPT') === today || !p.getProperty('LOG_SHEET')) return;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(2000)) return;
  try {
    p.setProperty('SWEPT', today); const id = logSheet(), book = readLog(id); checks(id, book);
    if (p.getProperty('DELETE_EXPIRED') !== 'yes') return;
    const slots = p.getProperties(); let left = 20;
    book.rows.forEach(r => {
      if (!/(^|\. )EXPIRED/.test(r['Needs attention']) || !isId(r['Report ID']) || left-- <= 0) return;
      const slot = Object.keys(slots).find(k => k.indexOf('report ') === 0 && k.slice(-36) === r['Report ID']); if (!slot) return;
      let said;
      try { DriveApp.getFolderById(slots[slot]).setTrashed(true); p.deleteProperty(slot); said = 'Deleted ' + today; } catch (err) { said = (r['Needs attention'].split('EXPIRED')[0]) + 'EXPIRED, but this account is not allowed to delete. Give atlas@ the Content manager role, or delete the folder by hand'; }
      writeLog(id, book, r.row, { 'Needs attention': said });
    });
  } finally { lock.releaseLock(); }
}

/* A tablet gets a new name, like E461-A. Its folder and its lines in the log follow. Two tablets can never share a name. */
function rename(q) {
  const folder = tabletFor(q), name = clean(q.tablet, 40);
  if (!folder) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  if (!name) return { ok: false, why: 'server', message: 'Pick a name first.' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const p = PropertiesService.getScriptProperties(), slot = 'tablet ' + hash(String(q.key)), all = p.getProperties();
    const taken = Object.keys(all).some(k => k.indexOf('tablet ') === 0 && k !== slot && JSON.parse(all[k]).name.toLowerCase() === name.toLowerCase()), same = DriveApp.getFolderById(UPLOADS).getFoldersByName(name); let other = taken;
    while (same.hasNext()) { const f = same.next(); if (!f.isTrashed() && f.getId() !== folder.getId()) other = true; }
    if (other) return { ok: false, why: 'server', message: 'Another tablet already has that name. Pick the next letter.' };
    folder.setName(name); p.setProperty(slot, JSON.stringify(Object.assign(JSON.parse(all[slot]), { name: name, folder: folder.getId() })));
    if (/^T-[A-Z0-9]{5}$/.test(q.id) && p.getProperty('LOG_SHEET')) try { const id = logSheet(), book = readLog(id); book.rows.forEach(r => { if (r['Tablet'].slice(-7) === q.id) writeLog(id, book, r.row, { 'Tablet': name + ' ' + q.id }); }); checks(id, readLog(id)); } catch (err) { console.error(err); }
    return { ok: true, tablet: name };
  } finally { lock.releaseLock(); }
}

function turnOnDeleting() { PropertiesService.getScriptProperties().setProperty('DELETE_EXPIRED', 'yes'); console.log('Expired reports now go to the Trash.'); }
function turnOffDeleting() { PropertiesService.getScriptProperties().setProperty('DELETE_EXPIRED', 'no'); console.log('Expired reports are only marked.'); }

/* Run this in the editor after any update, before deploying. It proves each step on the real Drive and shows counts only, never names. */
function check() {
  const test = (what, work) => { try { console.log('OK    ' + what + ': ' + work()); } catch (err) { console.log('FAIL  ' + what + ': ' + err.message); } };
  const one = found => found.hasNext() ? found.next() : null;
  test('Member list', () => { const l = members(true); return l.length + ' names, ' + l.filter(r => isMail(r[2])).length + ' with email, ' + l.filter(r => /^y/i.test(r[3])).length + ' officers'; });
  test('Emails left today', () => MailApp.getRemainingDailyQuota());
  const top = folderFor('ATLAS self test');
  let folder = null, file = null;
  test('Make a folder', () => { folder = one(top.getFolders()) || top.createFolder('New'); return 'yes'; });
  test('Rename a folder', () => { const name = 'Test ' + Date.now(); folder.setName(name); return DriveApp.getFolderById(folder.getId()).getName() === name; });
  test('File a report', () => { file = one(folder.getFilesByName('Report.pdf')) || folder.createFile(Utilities.newBlob('first', 'application/pdf', 'Report.pdf')); return 'yes'; });
  test('Replace a report', () => {
    const text = 'second ' + Date.now(); Drive.Files.update({}, file.getId(), Utilities.newBlob(text, 'application/pdf', 'Report.pdf'), { supportsAllDrives: true });
    let n = 0; const all = folder.getFilesByName('Report.pdf'); while (all.hasNext()) { all.next(); n++; }
    if (DriveApp.getFileById(file.getId()).getBlob().getDataAsString() !== text) throw new Error('the new copy did not match');
    return n + ' copy';
  });
  test('Report log', () => {
    const id = logSheet(), book = readLog(id), row = book.rows.reduce((m, x) => Math.max(m, x.row), TOP) + 1;
    writeLog(id, book, row, { 'Notes': 'typed by a person' }); writeLog(id, book, row, { 'Address': '=1+1', 'Date': '2026-01-02' }); const got = readLog(id).rows.filter(r => r.row === row)[0]; writeLog(id, book, row, { 'Address': '', 'Date': '', 'Notes': '' });
    if (got['Notes'] !== 'typed by a person') throw new Error('a note typed by a person was lost');
    if (got['Address'] !== '=1+1' || got['Date'] !== '2026-01-02') throw new Error('words or dates did not come back the same');
    const now = readLog(id); checks(id, now); return now.rows.length + ' reports, ' + HEADS.length + ' columns found';
  });
  test('Preplans', () => { const f = one(DriveApp.getFolderById(UPLOADS).getFoldersByName('ATLAS 46 preplans')), m = f && one(f.getFilesByName('manifest.json')); if (!m) return 'none in Drive yet'; const l = JSON.parse(m.getBlob().getDataAsString()), gone = l.files.filter(x => !f.getFilesByName(x.name).hasNext()); if (gone.length) throw new Error(gone.length + ' files on the list are missing: ' + gone[0].name); return l.files.length + ' files, made ' + l.made; });
  test('Access', () => { const l = listing('check'), keys = Object.keys(store().getProperties()).filter(k => k.indexOf('master ') === 0); return l.devices.length + ' devices, ' + l.devices.filter(d => d.off).length + ' off, ' + l.codes.length + ' unused codes, master keys: ' + (keys.map(k => k.slice(7)).join(', ') || 'NONE'); });
  test('Map additions', () => { const l = readPins(pinSheet(true)).rows, n = l.filter(r => !r['Status']).length; return l.length + ' pins, ' + n + ' waiting to be checked'; });
  test('Allowed to delete', () => { const f = top.createFolder('Delete test'); f.setTrashed(true); if (!DriveApp.getFolderById(f.getId()).isTrashed()) throw new Error('still there'); return 'yes, a throwaway folder went to the Trash'; });
  test('Deleting expired reports', () => PropertiesService.getScriptProperties().getProperty('DELETE_EXPIRED') === 'yes' ? 'ON' : 'off, they are only marked');
}

const isMail = s => { const t = String(s || '').trim().toLowerCase(); return t.endsWith(COMPANY) && /^[a-z0-9._+-]+$/.test(t.slice(0, -COMPANY.length)); };

/* An officer sent a report to another officer or to themselves. Sends that report only, and only to a company address. */
function mail(q) {
  const tablet = tabletFor(q);
  if (!tablet) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  const to = String(q.to || '').trim().toLowerCase();
  if (!isMail(to) || !isId(q.id) || !q.folder || !isId(q.folder.id)) return { ok: false, why: 'server', message: 'The email address is not a company address.' };
  const sent = CacheService.getScriptCache();
  if (sent.get('mail ' + q.id)) return { ok: true, again: true };
  const folder = reportFolder(tablet, q.folder), found = notesIn(folder, NOTES);
  if (!found.hasNext()) return { ok: false, why: 'server', message: 'The report has not reached Drive yet.' };
  const pdf = found.next().getBlob().setName(folder.getName() + '.pdf'), fits = pdf.getBytes().length < 20 * 1024 * 1024;
  const mail = { to: to, name: 'ATLAS 46', subject: 'ATLAS 46 field notes: ' + folder.getName(), attachments: fits ? [pdf] : [],
    body: 'FIELD NOTES ONLY. THIS IS NOT AN OFFICIAL REPORT.\r\nWorking notes to help write the RMS report. The official report is the one filed in the RMS.\r\n\r\n' + (fits ? 'The notes are attached.' : 'The notes are too large to attach.') + '\r\n\r\nOfficer in charge of report: ' + (clean(q.by, 60) || 'not given') +
      '\r\n\r\nFull-size photos are in the company Drive, for those with access:\r\n' + folder.getUrl() + '\r\n' };
  if (isMail(q.reply)) mail.replyTo = String(q.reply).trim().toLowerCase();
  MailApp.sendEmail(mail);
  sent.put('mail ' + q.id, '1', 21600);
  return { ok: true };
}

/* ==== ACCESS: who may use ATLAS 46 ====
   Each device has a line in Script Properties: "tablet" and the fingerprint of its key, holding { name, person, folder, linked, id, device, version, seen, off, lost }.
   Each unused one-time code has a line: "code" and its fingerprint, holding { name, person, made }. The codes themselves are never kept. */
const CHECK_DAYS = 30; /* A device that has not checked in for this long locks until it does. */
const CODE_DAYS = 7;
const DAY = 864e5;
const store = () => PropertiesService.getScriptProperties();
function locked(work) { const lock = LockService.getScriptLock(); lock.waitLock(30000); try { return work(); } finally { lock.releaseLock(); } }

/* Nothing for a device that is turned off, removed or unknown. lost: true tells it to lock this minute instead of after the call. */
function refused(q) {
  const saved = store().getProperty('tablet ' + hash(String(q.key)));
  if (!saved) return { ok: false, why: 'key', gone: true, message: 'This device is not activated.' };
  const t = JSON.parse(saved), all = store().getProperty('ALL_OFF') === 'yes';
  return t.off || all ? { ok: false, why: 'key', off: true, lost: !!t.lost, message: 'ATLAS 46 is turned off on this device.' } : null;
}

/* A device checks in. This is also how Master Control knows when it was last seen. */
function hello(q) {
  return locked(() => {
    const no = refused(q); if (no) return no;
    const slot = 'tablet ' + hash(String(q.key)), t = JSON.parse(store().getProperty(slot)), now = Date.now();
    const next = Object.assign({}, t, { id: /^T-[A-Z0-9]{5}$/.test(q.id) ? q.id : t.id || '', device: clean(q.device, 60) || t.device || '', version: clean(q.version, 20) || t.version || '' });
    if (now - (t.seen || 0) > 6e5 || JSON.stringify(next) !== JSON.stringify(t)) { next.seen = now; store().setProperty(slot, JSON.stringify(next)); }
    return { ok: true, tablet: t.name, person: t.person || '', days: CHECK_DAYS };
  });
}

/* A one-time code turns into a key that only that device has. */
function link(q) {
  const slot = 'code ' + hash(String(q.code || '')), first = store().getProperty(slot), folder = first ? folderFor(JSON.parse(first).name).getId() : '';
  return locked(() => {
    const p = store(), saved = p.getProperty(slot), c = saved && JSON.parse(saved);
    if (!c || Date.now() - c.made > CODE_DAYS * DAY) { if (c) p.deleteProperty(slot); Utilities.sleep(1500); return { ok: false, why: 'code', message: 'That code is not right, was already used, or is too old.' }; }
    if (p.getProperty('ALL_OFF') === 'yes') return { ok: false, why: 'code', message: 'ATLAS 46 is turned off for everyone right now.' };
    const key = Utilities.getUuid() + Utilities.getUuid();
    p.setProperty('tablet ' + hash(key), JSON.stringify({ name: c.name, person: c.person, folder: folder, linked: new Date().toISOString(), seen: Date.now() }));
    p.deleteProperty(slot); note(p, c.name, 'activated by ' + c.person);
    return { ok: true, key: key, tablet: c.name, person: c.person, days: CHECK_DAYS };
  });
}

function note(p, who, what) { let l = []; try { l = JSON.parse(p.getProperty('ACCESS_LOG') || '[]'); } catch (err) { /* start again */ } l.unshift([Date.now(), who, what]); while (JSON.stringify(l).length > 8000) l.pop(); p.setProperty('ACCESS_LOG', JSON.stringify(l)); }

/* Everything Master Control can do. Only for someone holding a master key. Never sends a device key, a report or a member name. */
function admin(q) {
  const p = store(), mark = hash(String(q.master || '')), all = p.getProperties(), who = Object.keys(all).filter(k => k.indexOf('master ') === 0 && all[k] === mark).map(k => k.slice(7))[0];
  if (!who || String(q.master).length < 40) { Utilities.sleep(1500); return { ok: false, why: 'master', message: 'That master key is not right.' }; }
  if (q.act === 'list') return listing(who);
  return locked(() => {
    if (q.act === 'code') {
      const name = clean(q.name, 40), person = clean(q.person, 60), now = p.getProperties();
      if (!name || !person) return { ok: false, why: 'server', message: 'Fill in the device name and the person.' };
      if (/^ATLAS/i.test(name)) return { ok: false, why: 'server', message: 'A device name cannot start with ATLAS.' };
      if (Object.keys(now).some(k => /^(tablet|code) /.test(k) && JSON.parse(now[k]).name.toLowerCase() === name.toLowerCase())) return { ok: false, why: 'server', message: 'That device name is already on the list. Remove the old one first, or pick another name.' };
      const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
      const code = raw.slice(0, 12).map(b => letters[(b & 255) % letters.length]).join('');
      p.setProperty('code ' + hash(code), JSON.stringify({ name: name, person: person, made: Date.now() })); note(p, name, 'code made for ' + person + ' by ' + who);
      return Object.assign(listing(who), { code: code.replace(/(.{4})(?=.)/g, '$1-') });
    }
    if (q.act === 'alloff' || q.act === 'allon') { p.setProperty('ALL_OFF', q.act === 'alloff' ? 'yes' : 'no'); note(p, 'EVERYONE', (q.act === 'alloff' ? 'turned off' : 'turned on') + ' by ' + who); return listing(who); }
    if (!/^(tablet|code) [0-9a-f]{64}$/.test(q.slot) || !p.getProperty(q.slot)) return { ok: false, why: 'server', message: 'That line is not on the list any more.' };
    const t = JSON.parse(p.getProperty(q.slot)), device = q.slot.indexOf('tablet') === 0;
    if (q.act === 'remove') { p.deleteProperty(q.slot); note(p, t.name, (device ? 'removed by ' : 'code canceled by ') + who); return listing(who); }
    if (!device) return { ok: false, why: 'server', message: 'A code can only be canceled.' };
    if (q.act === 'person') { const person = clean(q.person, 60); if (!person) return { ok: false, why: 'server', message: 'Type a name first.' }; t.person = person; note(p, t.name, 'now ' + person + ', by ' + who); }
    else if (q.act === 'off' || q.act === 'lost') { t.off = Date.now(); t.lost = q.act === 'lost'; note(p, t.name, (t.lost ? 'LOST, locked at once' : 'turned off') + ' by ' + who); }
    else if (q.act === 'on') { delete t.off; delete t.lost; note(p, t.name, 'turned on by ' + who); }
    else return { ok: false, why: 'server', message: 'Unknown request.' };
    p.setProperty(q.slot, JSON.stringify(t)); return listing(who);
  });
}
function listing(who) {
  const all = store().getProperties(), pick = kind => Object.keys(all).filter(k => k.indexOf(kind + ' ') === 0).map(k => { const t = JSON.parse(all[k]); return { slot: k, name: t.name, person: t.person || '', id: t.id || '', device: t.device || '', version: t.version || '', linked: t.linked || '', seen: t.seen || 0, off: t.off || 0, lost: !!t.lost, made: t.made || 0 }; }).sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, who: who, now: Date.now(), days: CHECK_DAYS, codeDays: CODE_DAYS, allOff: all.ALL_OFF === 'yes', devices: pick('tablet'), codes: pick('code').filter(c => Date.now() - c.made < CODE_DAYS * DAY), log: JSON.parse(all.ACCESS_LOG || '[]') };
}
