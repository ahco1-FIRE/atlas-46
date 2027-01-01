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
    TABS = {}; ROWS = null; const q = JSON.parse(e.postData.contents);
    if (q.do === 'setup') return reply(link(q));
    if (q.do === 'admin') return reply(admin(q));
    const no = refused(q); if (no) return reply(no); /* every request below comes from a device that is turned on */
    if (stationOf(q) && STATION_MAY.indexOf(q.do) < 0) return reply({ ok: false, why: 'server', message: 'A station computer cannot do that.' });
    if (['attend', 'mail', 'finish', 'log'].indexOf(q.do) < 0) { try { crewMail(); } catch (err) { console.error(err); } try { tally(); } catch (err) { console.error(err); } }
    if (q.do === 'calls') return reply(recentCalls(q));
    if (q.do === 'attend') return reply(attend(q));
    if (q.do === 'who') return reply(whoWasThere(q));
    if (q.do === 'officer') return reply(officer(q));
    if (q.do === 'finish') return reply(finish(q));
    if (q.do === 'pincode') return reply(pinCode(q));
    if (q.do === 'pinset') return reply(pinSet(q));
    if (q.do === 'sign') return reply(sign(q));
    if (q.do === 'setup2') return reply(portalSetup(q));
    if (q.do === 'printed') return reply(printedNow(q));
    if (q.do === 'paper') return reply(paperFor(q));
    if (q.do === 'printcheck') return reply(printCheck(q));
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
  const list = members(q.mail === true); if (list && stationOf(q)) list.forEach(r => { if (r.length > 2) r[2] = ''; });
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
    calm('Values', 'update', { values: [PIN_HEADS] }, id, tabName(id) + 'A1:' + A1(PIN_HEADS.length - 1) + '1', { valueInputOption: 'RAW' });
    calm('', 'batchUpdate', { requests: [
      { updateSheetProperties: { properties: { sheetId: tab, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } },
      { repeatCell: { range: all, cell: { userEnteredFormat: { wrapStrategy: 'WRAP', verticalAlignment: 'MIDDLE', textFormat: { fontFamily: 'Arial', fontSize: 10 } } }, fields: 'userEnteredFormat(wrapStrategy,verticalAlignment,textFormat)' } },
      { repeatCell: { range: { sheetId: tab, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: PIN_HEADS.length }, cell: { userEnteredFormat: { backgroundColor: { red: .7, green: .07, blue: .1 }, textFormat: { fontFamily: 'Arial', fontSize: 10, bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } } } }, fields: 'userEnteredFormat(backgroundColor,textFormat)' } },
      { setDataValidation: { range: { sheetId: tab, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: 1 }, rule: { condition: { type: 'ONE_OF_LIST', values: [{ userEnteredValue: 'Checked' }, { userEnteredValue: 'Remove' }] }, showCustomUi: true, strict: false } } },
    ].concat(wide.map((w, n) => ({ updateDimensionProperties: { range: { sheetId: tab, dimension: 'COLUMNS', startIndex: n, endIndex: n + 1 }, properties: { pixelSize: w }, fields: 'pixelSize' } }))) }, id);
  }
  p.setProperty('PIN_SHEET', id); return id;
}
function readPins(id) {
  const all = calm('Values', 'get', id, tabName(id) + 'A1:AZ6000', { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [], top = all[0] || [], at = {};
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
    if (w.gone) { if (had && String(had['Tablet']) === tablet.getName()) calm('Values', 'update', { values: [['Remove']] }, id, cell('Status') + had.row, { valueInputOption: 'RAW' }); return { ok: true }; }
    if (had) return { ok: true, again: true };
    const size = (tabOf(id).gridProperties || { rowCount: 1e9 }).rowCount; if (book.next > size) calm('', 'batchUpdate', { requests: [{ appendDimension: { sheetId: tabOf(id).sheetId, dimension: 'ROWS', length: 500 } }] }, id);
    const photo = w.photo ? tablet.getFilesByName(clean(w.photo, 150)) : null;
    const v = { 'Status': '', 'Date': words(w.date, 10), 'What': w.kind, 'Note': words(w.note, 300), 'Address': words(w.address, 120), 'Near': words(w.near, 160), 'Flow': words(w.flow, 60), 'Added by': words(w.by, 60), 'Tablet': tablet.getName(), 'Photo': photo && photo.hasNext() ? photo.next().getUrl() : '', 'Map link': 'https://www.google.com/maps?q=' + Number(w.lat) + ',' + Number(w.lng), 'Latitude': Number(w.lat), 'Longitude': Number(w.lng), 'Position': words(w.how, 80), 'Pin ID': q.id };
    calm('Values', 'batchUpdate', { valueInputOption: 'RAW', data: PIN_HEADS.map(h => ({ range: cell(h) + book.next, values: [[v[h]]] })) }, id);
    return { ok: true };
  } finally { lock.releaseLock(); }
}
function members(mail) {
  const found = DriveApp.getFolderById(UPLOADS).getFilesByName('ATLAS 46 active members');
  while (found.hasNext()) {
    const f = found.next(); if (f.isTrashed()) continue;
    const rows = calm('Values', 'get', f.getId(), 'A2:D300').values || [];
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
/* Google lets this account read sheets only so many times a minute (60 unless Google raises it), counted across every tablet and station together. So one request reads the member list and each sheet's name once, and if Google says to slow down it waits and asks again. Only a refusal is repeated: Google did nothing with it, so nothing is written twice. */
let TABS = {}, ROWS = null;
function calm(part, what) {
  const a = [].slice.call(arguments, 2), at = part ? Sheets.Spreadsheets[part] : Sheets.Spreadsheets; if (what === 'batchUpdate' && !part) TABS = {};
  for (let n = 0; ; n++) try { return at[what].apply(at, a); } catch (err) { if (n > 4 || !/quota|429|rate limit/i.test(String(err))) throw err; Utilities.sleep([3, 6, 12, 20, 25][n] * 1000); }
}
const tabOf = id => { if (TABS[id]) return TABS[id]; const all = calm('', 'get', id).sheets; return TABS[id] = (all.filter(s => s.properties.title === 'Reports')[0] || all[0]).properties; };
const tabName = id => "'" + String(tabOf(id).title || 'Reports').replace(/'/g, "''") + "'!";
/* Everything on the sheet: where each column is now, and each line as { row, 'Date': ..., ... }. */
function readLog(id, older) {
  const tab = tabName(id), all = calm('Values', 'get', id, tab + 'A1:AZ6000', { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [];
  const top = all.findIndex(r => r.indexOf('Report ID') >= 0), at = {}; if (top < 0) throw new Error('The report log has lost its title row.');
  all[top].forEach((h, n) => { if (h && !(h in at)) at[h] = n; });
  const lost = HEADS.filter(h => !(h in at) && !(OLD[h] in at)); if (lost.length && !older) throw new Error('The report log is missing the column ' + lost.join(', '));
  const rows = all.slice(top + 1).map((r, n) => { const o = { row: top + 2 + n }; HEADS.forEach(h => { const v = r[h in at ? at[h] : at[OLD[h]]]; o[h] = DAYS.indexOf(h) >= 0 ? undate(v) : String(v == null ? '' : v); }); return o; }).filter(o => HEADS.some(h => o[h]));
  return { tab: tab, at: at, rows: rows };
}
/* Writes only the cells named, so what people typed anywhere else on the line stays. RAW keeps words as words: a cell that starts with = can never run as a formula. */
function writeLog(id, log, row, facts) {
  calm('Values', 'batchUpdate', { valueInputOption: 'RAW', data: Object.keys(facts).map(h => ({ range: log.tab + A1(log.at[h]) + row, values: [[DAYS.indexOf(h) >= 0 ? serial(facts[h]) : facts[h]]] })) }, id);
}
const dayOf = t => Utilities.formatDate(new Date(t), 'America/New_York', 'yyyy-MM-dd');
/* "26-0999", "26-00999" and "26-999" are the same call. A bare "999" gets the year of the call. */
const callKey = s => String(s || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).map(x => x.replace(/^0+(?=.)/, '')).join('-');
const words = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const count = v => /^\d{1,5}$/.test(String(v)) ? Number(v) : '', yes = v => /^(y|true)/i.test(String(v).trim());

/* The look of the sheet. Runs once, when the sheet is made or when this version first meets an older one. Lines already there are carried over. */
function dress(id) {
  const had = calm('Values', 'get', id, tabName(id) + 'A1:AZ6000', { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [], rows = had.length ? readLog(id, true).rows.filter(o => o['Report ID'] !== SELF) : [];
  const book = calm('', 'get', id), sheet = book.sheets.filter(s => s.properties.title === 'Reports')[0] || book.sheets[0], tab = sheet.properties.sheetId, old = book.sheets.filter(s => s.properties.title === 'Overview')[0], N = HEADS.length, col = h => HEADS.indexOf(h), L = h => 'Reports!$' + A1(col(h)) + '$' + (TOP + 1) + ':$' + A1(col(h));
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
  calm('', 'batchUpdate', { requests: first }, id);
  const body = rows.map(o => HEADS.map(h => DAYS.indexOf(h) >= 0 ? serial(o[h]) : h === 'People' || h === 'Photos' ? count(o[h]) : o[h]));
  calm('Values', 'clear', {}, id, 'Reports!A1:AZ6000');
  calm('Values', 'update', { values: [['ATLAS 46 REPORT LOG'], ['Annandale Hose Company No. 1. Field notes only. This is not an official report. The official report is the one in the RMS.'], ['White columns fill themselves in. The three shaded columns are yours: Filed in RMS, Keep (saves a report from the 60-day delete) and Notes.'], HEADS].concat(body) }, id, 'Reports!A1:' + A1(N - 1) + (TOP + body.length), { valueInputOption: 'RAW' });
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
  calm('', 'batchUpdate', { requests: R }, id);
  const log = readLog(id); log.rows.forEach(o => folderLink(id, log, o.row, o['Folder']));
}
/* "Open folder" instead of a long address. Only a Drive address made by Google is ever turned into a link. */
function folderLink(id, log, row, url) {
  if (!/^https:\/\/drive\.google\.com\/[\w\/?=.&-]+$/.test(url)) return;
  calm('Values', 'update', { values: [['=HYPERLINK("' + url + '","Open folder")']] }, id, log.tab + A1(log.at['Folder']) + row, { valueInputOption: 'USER_ENTERED' });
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
    if (!had && row > (tabOf(id).gridProperties || { rowCount: 1e9 }).rowCount) calm('', 'batchUpdate', { requests: [{ appendDimension: { sheetId: tabOf(id).sheetId, dimension: 'ROWS', length: 500 } }] }, id);
    writeLog(id, book, row, facts); folderLink(id, book, row, folder.getUrl());
    checks(id, readLog(id));
    callFromReport(q, r, tablet, folder);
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
      try { DriveApp.getFolderById(slots[slot]).setTrashed(true); dropMirror(r['Report ID']); p.deleteProperty(slot); p.deleteProperty('signed ' + r['Report ID']); said = 'Deleted ' + today; } catch (err) { said = (r['Needs attention'].split('EXPIRED')[0]) + 'EXPIRED, but this account is not allowed to delete. Give atlas@ the Content manager role, or delete the folder by hand'; }
      writeLog(id, book, r.row, { 'Needs attention': said });
    });
  } finally { lock.releaseLock(); }
}

/* A tablet gets a new name, like E461-A. Its folder and its lines in the log follow. Two tablets can never share a name. */
function rename(q) {
  const folder = tabletFor(q), name = clean(q.tablet, 40);
  if (!folder) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  if (!name || /^STATION-[12]$/i.test(name)) return { ok: false, why: 'server', message: 'Pick another name.' };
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
  test('Calls list', () => { const l = readCalls(callSheet(true)).list; return l.length + ' calls, ' + l.filter(c => !c.oic).length + ' with no officer in charge'; });
  test('Officer PINs', () => { const l = memberRows().filter(isOfficer); return l.filter(r => store().getProperty(pinSlot(r))).length + ' of ' + l.length + ' officers have set one'; });
  test('Make an attendance PDF and move a folder', () => { const a = inside(top, 'Move from'), b = inside(top, 'Move to'), f = a.createFolder('Call'); paper(f, 'Test.pdf', pdfOf(stationPage({ number: '26-00000', date: '2026-01-01' }, '2', { by: 'Test', people: [{ who: '901 Pat Example', unit: 'E461' }] }), 'Test.pdf')); f.moveTo(b); const file = f.getFilesByName('Test.pdf').next(), head = file.getBlob().getDataAsString().slice(0, 4), ok = under(f, b); f.setTrashed(true); if (head !== '%PDF' || !ok) throw new Error('the PDF or the move did not work'); return 'yes'; });
  test('Printers', () => ['1', '2'].map(s => { const h = printer(s); return 'Station ' + s + ': ' + (h.kind === 'email' ? 'by email to ' + h.to : h.kind === 'station' ? 'its computer prints' : 'OFF'); }).join(', '));
  test('Archive', () => { const at = store().getProperty('ARCHIVE'); if (!at) return 'OFF, no archive folder set'; const f = DriveApp.getFolderById(at); return 'on: ' + f.getName(); });
  test('Attendance record', () => { if (!store().getProperty('ARCHIVE')) return 'OFF, no archive folder set'; tally(true); return 'up to date'; });
  test('Captain', () => captain() || 'NOBODY is marked Captain in column D, so calls with no officer reach nobody');
  test('Backup for the Captain', () => { const r = memberRows().filter(x => /backup/i.test(x[3]))[0]; return r ? named(r) : 'nobody, so only the Captain is reminded'; });
  test('Run Reports folder', () => { const id = runReports(); if (!id) return 'not set, so call folders go to the uploads drive'; const f = DriveApp.getFolderById(id), a = f.createFolder('ATLAS test, delete'), b = f.createFolder('ATLAS test 2, delete'); a.moveTo(b); const t = top.createFile(Utilities.newBlob('test', 'text/plain', 'Copy test.txt')); t.makeCopy('Copy test.txt', b); const ok = b.getFilesByName('Copy test.txt').hasNext(); t.setTrashed(true); b.setTrashed(true); if (!ok) throw new Error('the copy did not arrive'); return f.getName() + ': can add, copy in, move and delete'; });
  test('Officers can open their own folders', () => store().getProperty('SHARE_OFFICERS') === 'yes' ? 'ON' : 'off, nobody new can see anything');
  test('Allowed to delete', () => { const f = top.createFolder('Delete test'); f.setTrashed(true); if (!DriveApp.getFolderById(f.getId()).isTrashed()) throw new Error('still there'); return 'yes, a throwaway folder went to the Trash'; });
  test('Deleting expired reports', () => PropertiesService.getScriptProperties().getProperty('DELETE_EXPIRED') === 'yes' ? 'ON' : 'off, they are only marked');
}

const isMail = s => { const t = String(s || '').trim().toLowerCase(); return t.endsWith(COMPANY) && /^[a-z0-9._+-]+$/.test(t.slice(0, -COMPANY.length)); };

/* An officer sent a report to another officer or to themselves. Sends that report only, and only to a company address. */
function mail(q) {
  const tablet = tabletFor(q);
  if (!tablet) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  const to = String(q.to || '').trim().toLowerCase(), handIn = to === 'submit';
  if (!(handIn || isMail(to)) || !isId(q.id) || !q.folder || !isId(q.folder.id)) return { ok: false, why: 'server', message: 'The email address is not a company address.' };
  const sent = CacheService.getScriptCache();
  const before = sent.get('mail ' + q.id); if (before) return Object.assign({ ok: true, again: true }, before.charAt(0) === '{' ? JSON.parse(before) : {});
  const folder = reportFolder(tablet, q.folder), found = notesIn(folder, NOTES);
  if (handIn && (q.quick || found.hasNext())) { const done = submitted(q, found.hasNext() ? found.next() : null, folder); sent.put('mail ' + q.id, JSON.stringify(done), 21600); return Object.assign({ ok: true }, done); }
  if (!found.hasNext()) return { ok: false, why: 'server', message: 'The report has not reached Drive yet.' };
  const file = found.next();
  const pdf = file.getBlob().setName(folder.getName() + '.pdf'), fits = pdf.getBytes().length < 20 * 1024 * 1024;
  const call = callOf(q.folder.id);
  send({ to: to, reply: isMail(q.reply) ? String(q.reply).trim().toLowerCase() : '', subject: 'ATLAS 46 field notes: ' + folder.getName(), attachments: fits ? [pdf] : [], title: 'Field notes', lead: fits ? 'The notes are attached.' : 'The notes are too large to attach. Use the link below.', warn: 'FIELD NOTES ONLY. THIS IS NOT AN OFFICIAL REPORT. Working notes to help write the RMS report.',
    facts: [['Call', call && call.number || folder.getName()], ['Date', call ? usDate(call.date) : ''], ['Location', call ? call.address : ''], ['Officer in charge of report', clean(q.by, 60) || 'not given']], link: ['Open the full-size photos', folder.getUrl()], foot: 'The link works only for people who have access to that folder.' });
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
  return t.off || all ? { ok: false, why: 'key', off: true, lost: !!t.lost || /^STATION-[12]$/i.test(t.name), /* a shared computer is never in the middle of a call, so it locks at once */ message: 'ATLAS 46 is turned off on this device.' } : null;
}

/* A device checks in. This is also how Master Control knows when it was last seen. */
function hello(q) {
  return locked(() => {
    const no = refused(q); if (no) return no;
    const slot = 'tablet ' + hash(String(q.key)), t = JSON.parse(store().getProperty(slot)), now = Date.now();
    const next = Object.assign({}, t, { id: /^T-[A-Z0-9]{5}$/.test(q.id) ? q.id : t.id || '', device: clean(q.device, 60) || t.device || '', version: clean(q.version, 20) || t.version || '' });
    if (now - (t.seen || 0) > 6e5 || JSON.stringify(next) !== JSON.stringify(t)) { next.seen = now; store().setProperty(slot, JSON.stringify(next)); }
    return { ok: true, tablet: t.name, person: t.person || '', days: CHECK_DAYS, printers: { 1: printer('1').kind, 2: printer('2').kind } };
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

/* Everything Master Control can do. Only for someone holding a master key. Never sends a device key, a report, a PIN or an email address. Member names go only to the officers panel. */
function admin(q) {
  const p = store(), mark = hash(String(q.master || '')), all = p.getProperties(), who = Object.keys(all).filter(k => k.indexOf('master ') === 0 && all[k] === mark).map(k => k.slice(7))[0];
  if (!who || String(q.master).length < 40) { Utilities.sleep(1500); return { ok: false, why: 'master', message: 'That master key is not right.' }; }
  if (q.act === 'list') return listing(who);
  if (q.act === 'office') { const no = change(q, who, true); return no || Object.assign(listing(who), { office: office() }); }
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
    else if (q.act === 'station') { const no = beStation(q.slot, q.to === '2' ? '2' : '1', true, who); return no || listing(who); }
    else return { ok: false, why: 'server', message: 'Unknown request.' };
    p.setProperty(q.slot, JSON.stringify(t)); return listing(who);
  });
}
function listing(who) {
  const all = store().getProperties(), pick = kind => Object.keys(all).filter(k => k.indexOf(kind + ' ') === 0).map(k => { const t = JSON.parse(all[k]); return { slot: k, name: t.name, person: t.person || '', id: t.id || '', device: t.device || '', version: t.version || '', linked: t.linked || '', seen: t.seen || 0, off: t.off || 0, lost: !!t.lost, made: t.made || 0 }; }).sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, who: who, now: Date.now(), days: CHECK_DAYS, codeDays: CODE_DAYS, allOff: all.ALL_OFF === 'yes', devices: pick('tablet'), codes: pick('code').filter(c => Date.now() - c.made < CODE_DAYS * DAY), log: JSON.parse(all.ACCESS_LOG || '[]') };
}

/* ==== CALLS: everything about one call in one folder ====
   A call is matched by its AHCO Call # (the run number), then its CAD #, then its address and day, because Station 2 files before the run number exists. Its folder holds the Field Notes folder from every tablet, the attendance from each station,
   and one list of everybody. The folder sits inside the folder of the officer in charge, so changing the officer moves the whole call, and who can open it moves with it.
   Attendance is never deleted by the 60-day rule. Only the Field Notes folders are.
   "ATLAS 46 calls" is the list. Columns are found by title. "Record" is this program's own memory of the call: do not edit it. */
const CALLS = 'ATLAS 46 calls', CALL_HEADS = ['AHCO Call #', 'Date', 'CAD #', 'Address', 'Officer in charge', 'Station 1', 'Station 2', 'Field Notes', 'People', 'Needs attention', 'Folder', 'Officer history', 'Record'];
const OFFICERS = 'Calls by officer in charge', NOBODY = 'No officer in charge yet', EVERYBODY = 'All attendance for this call.pdf';
const RIGS = ['B46', 'C46', 'CAR461', 'CAR462', 'CAR463', 'DC46', 'E461', 'E462', 'GAT46', 'PT46', 'S46', 'TL46', 'TRL463', 'U46'];

/* A computer named STATION-1 or STATION-2 is shared by everybody, so it can only do this much. No maps, no preplans, no reports, no email addresses. */
const STATION_MAY = ['hello', 'roster', 'calls', 'attend', 'officer', 'finish', 'printed', 'paper', 'pincode', 'pinset', 'setup2'];
function stationOf(q) { const v = store().getProperty('tablet ' + hash(String(q.key))), m = v && /^STATION-([12])$/i.exec(JSON.parse(v).name); return m ? m[1] : ''; }

function callSheet(make) {
  const p = store(), known = p.getProperty('CALL_SHEET');
  if (known) try { if (!DriveApp.getFileById(known).isTrashed()) return known; } catch (err) { /* looked for again below */ }
  const found = DriveApp.getFolderById(UPLOADS).getFilesByName(CALLS); let id = null;
  while (found.hasNext() && !id) { const f = found.next(); if (!f.isTrashed()) id = f.getId(); }
  if (!id && !make) return null;
  if (!id) {
    id = Drive.Files.create({ name: CALLS, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [UPLOADS] }, null, { supportsAllDrives: true }).id;
    const tab = tabOf(id).sheetId, N = CALL_HEADS.length, wide = [110, 100, 110, 250, 190, 200, 200, 200, 70, 320, 260, 300, 100], text = (o, bold) => Object.assign({ fontFamily: 'Arial', fontSize: 10, bold: !!bold }, o);
    calm('Values', 'update', { values: [CALL_HEADS] }, id, tabName(id) + 'A1:' + A1(N - 1) + '1', { valueInputOption: 'RAW' });
    calm('', 'batchUpdate', { requests: [
      { updateSheetProperties: { properties: { sheetId: tab, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } },
      { repeatCell: { range: { sheetId: tab, startColumnIndex: 0, endColumnIndex: N }, cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' }, wrapStrategy: 'WRAP', verticalAlignment: 'MIDDLE', textFormat: text({}) } }, fields: 'userEnteredFormat(numberFormat,wrapStrategy,verticalAlignment,textFormat)' } },
      { repeatCell: { range: { sheetId: tab, startColumnIndex: N - 1, endColumnIndex: N }, cell: { userEnteredFormat: { wrapStrategy: 'CLIP' } }, fields: 'userEnteredFormat.wrapStrategy' } },
      { repeatCell: { range: { sheetId: tab, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: N }, cell: { userEnteredFormat: { backgroundColor: { red: .7, green: .07, blue: .1 }, textFormat: text({ foregroundColor: { red: 1, green: 1, blue: 1 } }, true) } }, fields: 'userEnteredFormat(backgroundColor,textFormat)' } },
    ].concat(wide.map((w, n) => ({ updateDimensionProperties: { range: { sheetId: tab, dimension: 'COLUMNS', startIndex: n, endIndex: n + 1 }, properties: n === N - 1 ? { pixelSize: w, hiddenByUser: true } : { pixelSize: w }, fields: n === N - 1 ? 'pixelSize,hiddenByUser' : 'pixelSize' } }))) }, id);
  }
  p.setProperty('CALL_SHEET', id); return id;
}
function readCalls(id) {
  const all = calm('Values', 'get', id, tabName(id) + 'A1:AZ6000', { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [], top = all[0] || [], at = {};
  top.forEach((h, n) => { if (h && !(h in at)) at[h] = n; }); const lost = CALL_HEADS.filter(h => !(h in at)); if (lost.length) throw new Error('The calls sheet is missing the column ' + lost.join(', '));
  const list = []; all.slice(1).forEach((r, n) => { try { const c = JSON.parse(r[at.Record]); c.row = n + 2; list.push(c); } catch (err) { /* a blank line, or one somebody typed */ } });
  return { id: id, at: at, next: all.length + 1, list: list };
}
/* Jason, 1 January 2027: a run number is the year, a dash and four numbers, 27-0003. "3", "27 3" and "27-00003" are the same call and are all written that way. */
const runNo = (v, date) => { const t = words(v, 30), yy = String(date).slice(2, 4), m = /^(\d\d)[\s\/.-]+(\d{1,5})$/.exec(t) || /^()(\d{1,4})$/.exec(t); return m && Number(m[2]) ? (m[1] || yy) + '-' + ('000' + Number(m[2])).slice(-Math.max(4, String(Number(m[2])).length)) : t; };
const numberKey = (v, date) => { const k = callKey(v); return /^\d{1,5}$/.test(k) ? String(date).slice(2, 4) + '-' + k : k; };
const inUse = c => Object.keys(c.reports).length + Object.keys(c.stations).length > 0;
function findCall(book, w) {
  const a = numberKey(w.number, w.date), c = callKey(w.cad), list = book.list.filter(inUse);
  return (a && list.filter(x => numberKey(x.number, x.date) === a)[0]) || (c && list.filter(x => callKey(x.cad) === c && (!a || !x.number))[0]) || null;
}
/* Station 2 files before anybody has a run number, so the address and the day have to do. House number and first word of the street, within a day. Two possible calls means no guess. */
const placeKey = v => { const s = String(v || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(), hw = /(?:^| )(\d{1,3}) (?:(north|south|east|west|n|s|e|w)(?:bound)? )?(?:mile|mm|mp)(?: marker)? (\d+)/.exec(s); if (hw) return 'highway ' + hw[1] + (hw[2] || '').charAt(0) + ' mile ' + hw[3]; const m = /^(\d+) (?:(?:n|s|e|w|north|south|east|west) )?([a-z]+)/.exec(s); return m ? m[1] + ' ' + m[2] : s; };
function sameplace(book, w) {
  const k = placeKey(w.address), day = Date.parse(w.date); if (k.length < 4) return null;
  const l = book.list.filter(x => inUse(x) && placeKey(x.address) === k && Math.abs(Date.parse(x.date) - day) <= DAY && !(w.number && x.number) && !(w.cad && x.cad && callKey(w.cad) !== callKey(x.cad)));
  return l.length === 1 ? l[0] : null;
}
function newCall(book, w) { const c = { row: book.next++, id: Utilities.getUuid(), number: '', cad: '', address: '', date: w.date, oic: '', past: [], reports: {}, stations: {} }; book.list.push(c); return c; }
const fill = (c, w, from) => { if (w.number && !c.number) c.from = from; ['number', 'cad', 'address'].forEach(k => { if (w[k] && !c[k]) c[k] = w[k]; }); };
function setOfficer(c, to, by) { if (c.oic === to) return; if (c.oic) c.past.push(c.oic); c.oic = to; c.history = ((c.history ? c.history + '\n' : '') + dayOf(Date.now()) + ': ' + (to || 'nobody') + ', by ' + by).slice(-1500); }
/* Two lines turn out to be one call. Everything moves to the first. Never when both hold a list from the same station, because one would be lost. */
const clashes = (a, b) => Object.keys(b.stations).filter(s => a.stations[s]);
function merge(a, b) {
  Object.keys(b.reports).forEach(k => { a.reports[k] = b.reports[k]; }); Object.keys(b.stations).forEach(s => { a.stations[s] = b.stations[s]; }); b.reports = {}; b.stations = {};
  ['number', 'cad', 'address'].forEach(k => { if (!a[k]) a[k] = b[k]; }); a.had = (a.had || []).concat(b.had || []); if (b.mailed) a.mailed = { sign: '', who: (a.mailed ? a.mailed.who : []).concat(b.mailed.who) }; delete b.mailed; delete b.mailAt; a.jobs = (a.jobs || []).concat(b.jobs || []); b.jobs = []; if (b.oic) { if (!a.oic) setOfficer(a, b.oic, 'joining two entries'); else if (a.oic !== b.oic) a.past.push(b.oic); }
}

/* A report arrived from a tablet. Runs inside the lock that log() holds. */
function callFromReport(q, r, tablet, folder) {
  const w = { number: runNo(r.number, words(r.date, 10)), cad: words(r.cad, 30), address: words(r.address, 120), date: words(r.date, 10) }, rid = q.folder.id, by = words(r.by, 60), has = callKey(w.number) || callKey(w.cad) || placeKey(w.address).length > 3;
  if (!has && !callSheet(false)) return;
  const book = readCalls(callSheet(true)), old = book.list.filter(c => c.reports[rid])[0], had = old && old.reports[rid];
  if (!has) { if (old) { delete old.reports[rid]; dropMirror(rid); settle(book, old); } return; }
  let call = findCall(book, w);
  if (old && call !== old) {
    const alone = Object.keys(old.reports).length === 1 && !Object.keys(old.stations).length, differs = w.number && old.number && numberKey(w.number, w.date) !== numberKey(old.number, old.date);
    if (!call && (alone || !differs || old.from === rid)) { call = old; if (differs || alone) { call.number = w.number; call.from = rid; } if (alone) call.cad = w.cad; } /* the number was added or corrected, and everything filed with it follows */
    else if (call && !old.number && !clashes(call, old).length) merge(call, old); /* the number shows these two were the same call all along */
    else delete old.reports[rid];
  }
  if (!call) call = sameplace(book, w) || newCall(book, w);
  fill(call, w, rid); if (w.address) call.address = w.address;
  const ink = JSON.parse(store().getProperty('signed ' + rid) || 'null'), signed = ink && ink.sum === String(r.sum) ? ink : null;
  /* The first report to name an officer sets it, so the field stays quick. Changing it afterwards takes an officer's PIN: here, by signing the notes that name somebody else. Until then it is only asked for. An old report sent again never undoes a change made at the station. */
  let want = had && had.by !== by ? !!by : !!(had && had.want); const before = call.oic;
  if (by && !call.oic) setOfficer(call, by, tablet.getName() + ', first to name one'); else if (want && signed && by !== call.oic) setOfficer(call, by, signed.who + ', on ' + tablet.getName());
  if (call.oic === by) want = false;
  call.reports[rid] = { by: by, tablet: tablet.getName(), people: crewOf(r.crew), folder: folder.getId(), want: want, signed: signed ? signed.who : '', filed: had && had.filed || '', half: had && had.half, paper: had && had.paper, did: had && had.did, type: words(r.type, 160), writer: words(r.writer, 60), quick: r.quick === true, form: reportOf(r.form) }; archiveLatest(call, rid, folder, String(r.sum || ''));
  settle(book, call); if (old && old !== call) settle(book, old);
  if (call.finished && call.oic && call.oic !== before) { mailOfficer(call); saveCall(book, call); } /* it was sent before this officer was known, so they have not heard about it */
}
const top_ = () => { const l = memberRows(), at = w => { const r = l.filter(x => roleWords(x).indexOf(w) >= 0)[0]; return r ? r[1] : ''; }; return { chief: at('Chief'), deputy: at('Deputy Chief') }; };
/* The call report. Everything is optional, nothing is trusted: only known boxes, and only so long. */
const REPORT_BOXES = { exposure: 20, alarm: 12, dispatched: 12, arrived: 12, cleared: 12, service: 12, type: 160, actions: 200, use: 120, zip: 10, last: 60, first: 40, mi: 3, phone: 30, hurtFire: 4, hurtOther: 4, deadFire: 4, deadOther: 4, aid: 30, aidIds: 80 };
function reportOf(r) {
  if (!r || typeof r !== 'object') return null; const o = {}; Object.keys(REPORT_BOXES).forEach(k => { const v = words(r[k], REPORT_BOXES[k]); if (v) o[k] = v; });
  const long = String(r.narrative || '').replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, 8000); if (long) o.narrative = long;
  const u = {}; UNITS_14.forEach(k => { const x = (r.units || {})[k] || {}, d = words(x.driver, 60), f = words(x.officer, 60); if (d || f) u[k] = { driver: d, officer: f }; }); if (Object.keys(u).length) o.units = u;
  const cars = (Array.isArray(r.cars) ? r.cars : []).slice(0, 4).map(x => ({ make: words(x && x.make, 60), plate: words(x && x.plate, 40), info: words(x && x.info, 160) })); if (cars.some(x => x.make || x.plate || x.info)) o.cars = cars; return Object.keys(o).length ? o : null;
}
const crewOf = (l, only) => (Array.isArray(l) ? l : []).slice(0, 120).map(p => ({ who: words(p && p.who, 60), unit: words(p && p.unit, 20), guest: p && p.guest ? 1 : undefined })).filter(p => p.who && (!only || only.indexOf(p.unit) >= 0));

/* One station's attendance for one call. Sending it again replaces that station's list, never the other station's. No run number needed: the officer adds it later.
   Station 1 can also type in the sheet that Station 2 faxed on paper, so nobody has to change how they work. */
function attend(q) {
  const me = stationOf(q), w = q.attend || {}, st = me === '1' && w.station === '2' ? '2' : me; if (!st) return { ok: false, why: 'server', message: 'Only a station computer can file station attendance.' };
  const list = crewOf(w.people, RIGS.concat('Station ' + st)), by = words(w.by, 60), info = { number: runNo(w.number, words(w.date, 10)), date: words(w.date, 10), cad: '', address: words(w.address, 120) };
  if (!isId(q.id) || !(callKey(info.number) || info.address || isId(w.call)) || !by || !/^\d{4}-\d\d-\d\d$/.test(info.date) || !list.length || list.length !== (w.people || []).length) return { ok: false, why: 'server', message: 'The attendance was not complete.' };
  return locked(() => {
    const book = readCalls(callSheet(true)), old = book.list.filter(c => c.stations[st] && c.stations[st].id === q.id)[0];
    const call = (isId(w.call) && book.list.filter(c => c.id === w.call && inUse(c))[0]) || findCall(book, info) || (!w.other && sameplace(book, info)) || (old && !w.moved && old) || newCall(book, info);
    const lastOf = x => x && x.half ? x.before : x, lastSheet = old && lastOf(old.stations[st]); if (old && old !== call) { delete old.stations[st]; if (old.mailed || old.mailAt) crewDue(old); } /* it was on the wrong call */
    const paper = st !== me, half = call.stations[st], was = half && half.half ? half.before : half, last = was || (old && old !== call && lastSheet), sign = sheetSign(by, list), again = was && was.sign === sign;
    fill(call, info, 'station'); call.stations[st] = { id: q.id, by: by, people: list, on: dayOf(Date.now()), sign: sign, paper: paper }; const form = paper ? null : reportOf(w.report), formSign = form ? hash(JSON.stringify(form)).slice(0, 16) : '', formBefore = last && last.formSign || ''; if (form) { call.stations[st].report = form; call.stations[st].formSign = formSign; }
    /* Until the papers and emails below are done it is marked half, with the last finished one beside it. If anything stops it, sending again does all of it and not just the rest. */
    const wrote = !!form && (formSign !== formBefore || !again), doing = !again || wrote; if (doing) { call.stations[st].half = 1; call.stations[st].before = last || undefined; }
    settle(book, call); if (old && old !== call) settle(book, old);
    const at = places((Array.isArray(w.print) ? w.print : []).concat(paper ? [] : ['1', st])); /* Station 1 always. Station 2's own sheets come out there too (Jason, 1 January 2027). */
    if (!again) {
      const name = 'Station ' + st + ' attendance' + (last ? ' CORRECTED' : '') + '.pdf', page = paperPdf(call, st, !!last, name, true); archive(call, page, name);
      if (st !== '1') print(call, st, at, !!last);
      crewDue(call);
    }
    if (wrote) { const n = 'Call report, Station ' + st + (formBefore ? ' CORRECTED' : '') + '.pdf'; archive(call, paperPdf(call, 'f' + st, !!formBefore, n), n); if (st !== '1') print(call, 'f' + st, at, !!formBefore); }
    if (st === '1' && doing) print(call, '1', at, !!(last || formBefore)); /* Station 1 has one form for the attendance and the run report, so one paper comes out */
    if (doing) { delete call.stations[st].half; delete call.stations[st].before; mailOfficer(call, '', 'Station ' + st + (last ? ' corrected its ' : ' filed its ') + (wrote ? (again ? 'call report.' : 'attendance and call report.') : 'attendance.')); saveCall(book, call); }
    return { ok: true, call: call.id, printed: call.printed || {} };
  });
}
const sheetSign = (by, l) => hash(JSON.stringify([by, l.map(p => p.who + '|' + p.unit + (p.guest ? '|1' : '')).sort()])).slice(0, 16), listSign = c => hash(JSON.stringify([c.number, c.oic, everybody(c).map(p => [p.who, p.units])])).slice(0, 16);

/* Every kind of page. 1 and 2: a station's attendance. f1 and f2: its call report. a:ID and f:ID: the attendance and the run report submitted on a tablet. all: everybody on the call. */
function pageOf(c, kind, fixed) {
  const m = /^([af]):(.+)$/.exec(kind); if (kind === 'all') return allPage(c, everybody(c), fixed);
  if (m) { const x = c.reports[m[2]], p = x && x.paper; return !p ? '' : m[1] === 'a' ? (p.people.length ? stationPage(c, x.tablet, p, fixed, top_()) : '') : p.report ? callPage(c, p.report, everybody(c), p.writer || p.by, fixed) : ''; }
  const x = c.stations[kind.slice(-1)]; return !x ? '' : kind.charAt(0) === 'f' ? (x.report ? callPage(c, x.report, everybody(c), x.by, fixed) : '') : stationPage(c, kind, x, fixed, top_());
}
const paperName = (c, kind) => { const m = /^([af]):(.+)$/.exec(kind); return kind === 'all' ? EVERYBODY : m ? (m[1] === 'a' ? 'Attendance' : 'Call report (Form 14)') + ', ' + clean(c.reports[m[2]].tablet, 30) + '.pdf' : kind.charAt(0) === 'f' ? 'Run report, Station ' + kind.slice(1) + '.pdf' : 'Station ' + kind + ' attendance.pdf'; };
const kindsOf = c => ['1', '2', 'f1', 'f2'].concat([].concat.apply([], Object.keys(c.reports).map(k => ['a:' + k, 'f:' + k]))).filter(k => !!pageOf(c, k));
const formsIn = c => kindsOf(c).filter(k => k.charAt(0) === 'f').map(k => k.charAt(1) === ':' ? c.reports[k.slice(2)].tablet : 'Station ' + k.charAt(1)), sheetsIn = c => kindsOf(c).filter(k => k.charAt(0) === 'a').map(k => { const x = c.reports[k.slice(2)]; return x.tablet + ', ' + x.paper.people.length + ' listed'; });
/* The last two weeks, for the station screens. */
function recentCalls(q) {
  const st = stationOf(q), here = st && CacheService.getScriptCache().put('desk ' + st, String(Date.now()), 21600), prints = st ? waitingPrints().filter(p => p.at === st).map(p => p.id) : [], id = callSheet(false), how = { 1: printer('1').kind, 2: printer('2').kind };
  /* The station screens ask every minute, all day. When nothing changed they are told so, and the whole list is not read again. It is read once an hour no matter what. */
  const rev = hash(JSON.stringify([store().getProperty('CALLS_REV'), Math.floor(Date.now() / 36e5), dayOf(Date.now()), how, st ? board(st) : 0, prints, st])).slice(0, 20); if (st && q.rev === rev) return { ok: true, same: true };
  if (!id) return { ok: true, calls: [], printers: how, board: st ? board(st) : [], prints: prints };
  const all = readCalls(id).list, since = dayOf(Date.now() - 14 * DAY), lone = c => !c.oic && inUse(c), waits = c => lone(c) && (!!c.finished || c.date < dayOf(Date.now())), mine = all.filter(c => inUse(c) && (c.date >= since || lone(c))), year = dayOf(Date.now()).slice(2, 4);
  mine.sort((a, b) => b.date.localeCompare(a.date) || (!!a.number - !!b.number) || callKey(b.number).localeCompare(callKey(a.number), 'en', { numeric: true }));
  try { remind(all); mend(all); } catch (err) { console.error(err); }
  /* A tablet can leave the building, so it gets enough to pick the right call and nothing about who was there. A call with nobody in charge never drops off, however old it is. */
  const short = mine.filter(lone).concat(mine.filter(c => !lone(c)).slice(0, 25)); if (!st) return { ok: true, calls: short.map(c => ({ id: c.id, number: c.number, cad: c.cad, date: c.date, address: c.address, oic: c.oic, waits: waits(c), stations: {}, notes: [], all: [] })) };
  const jobs = []; if (st) all.forEach(c => (c.jobs || []).forEach(j => { if (j.at === st && pageOf(c, j.kind)) jobs.push({ call: c.id, id: j.id, html: sheetFor(c, j.kind, j.fixed), form: FORM_OF(j.kind) && store().getProperty(FORM_OF(j.kind)) ? 1 : undefined }); }));
  const top = all.map(c => numberKey(c.number, c.date)).filter(k => k.indexOf(year + '-') === 0).map(k => Number(k.slice(3)) || 0).reduce((m, n) => Math.max(m, n), 0);
  return { ok: true, rev: rev, prints: prints, board: board(st), printers: how, jobs: jobs.slice(0, 10), last: top ? year + '-' + ('000' + top).slice(-4) : '', calls: mine.filter(c => short.indexOf(c) >= 0).map(c => ({ id: c.id, number: c.number, cad: c.cad, date: c.date, address: c.address, oic: c.oic, waits: waits(c), notes: notesOf(c), type: Object.keys(c.reports).map(k => c.reports[k].type).filter(Boolean)[0] || '', forms: formsIn(c), field: Object.keys(c.reports).map(k => c.reports[k]).filter(x => x.paper).map(x => ({ from: x.tablet, people: x.paper.people.map(p => ({ who: p.who, unit: p.unit })), report: st === '1' && x.paper.report || null })), started: Object.keys(c.reports).map(k => c.reports[k]).filter(x => !x.paper).map(x => x.tablet), all: everybody(c), printed: c.printed || {}, told: c.told || {}, sent: c.sent || '', changed: !!c.finished && c.finished !== listSign(c), finished: !!c.finished, stations: Object.keys(c.stations).reduce((o, s) => { const x = c.stations[s]; o[s] = { id: x.id, by: x.by, people: x.people, paper: !!x.paper, report: s === st ? x.report : undefined }; return o; }, {}) })) };
}

/* A tablet asks who the stations and the other tablets listed for ONE call: the one its own notes are about. It never gets the lists of other calls. Jason, 30 December 2026. */
function whoWasThere(q) {
  const id = callSheet(false), w = q.call || {}, info = { number: words(w.number, 30), cad: words(w.cad, 30), address: words(w.address, 120), date: words(w.date, 10) }; if (!/^\d{4}-\d\d-\d\d$/.test(info.date)) return { ok: false, why: 'server', message: 'The call has no date.' };
  const book = id && readCalls(id), c = book && (book.list.filter(x => x.reports[q.id])[0] || findCall(book, info) || sameplace(book, info)); if (!c) return { ok: true, found: false };
  const list = l => l.map(p => ({ who: p.who, unit: p.unit }));
  return { ok: true, found: true, number: c.number, address: c.address, oic: c.oic, missing: ['1', '2'].filter(s => !c.stations[s]).map(s => 'Station ' + s),
    from: Object.keys(c.stations).sort().map(s => ({ name: 'Station ' + s, by: c.stations[s].by, people: list(c.stations[s].people) })).concat(Object.keys(c.reports).filter(k => k !== q.id && c.reports[k].people.length).map(k => ({ name: c.reports[k].tablet, by: c.reports[k].writer || c.reports[k].by, people: list(c.reports[k].people) }))) };
}

/* The officer adds the run number from the paper log. That prints the combined list and emails it to the officer in charge. Used again after a change, it sends the new list. */
function finish(q) {
  const st = stationOf(q); if (!st) return { ok: false, why: 'server', message: 'Use a station computer for this.' };
  const typed = words(q.number, 30), line = memberRows().filter(isOfficer).map(named); if (!callKey(typed) || !/\d/.test(typed)) return { ok: false, why: 'server', message: 'Type the run number from the log.' };
  return locked(() => {
    const id = callSheet(false), book = id && readCalls(id), c = book && book.list.filter(x => x.id === q.call && inUse(x))[0]; if (!c) return { ok: false, why: 'server', message: 'That call is not on the list any more. Go back and open it again.' };
    const number = runNo(typed, c.date), twin = book.list.filter(x => x !== c && inUse(x) && numberKey(x.number, x.date) === numberKey(number, c.date))[0];
    if (twin) {
      const both = clashes(c, twin), what = twin.date + (twin.address ? ', ' + twin.address : '');
      if (both.length) return { ok: false, why: 'server', message: 'Run number ' + number + ' is already on another call: ' + what + '. Check the log.' };
      if (!q.join) return { ok: false, why: 'join', message: 'Run number ' + number + ' is already on this one: ' + what + '. Is it the same call?' };
      merge(c, twin);
    }
    const toCaptain = !c.oic && q.officer === 'captain'; if (toCaptain && !captain()) return NO('Nobody is marked as Captain on the member list. Pick an officer.');
    if (!c.oic && c.finished && !toCaptain) return NO('This call already went to the Captain. An officer has to claim it or pass it on, with a PIN.');
    if (!c.oic && !toCaptain && line.indexOf(q.officer) < 0) return NO('Pick the officer in charge.');
    c.number = number; c.from = 'finish'; if (!c.oic && !toCaptain) setOfficer(c, q.officer, 'Station ' + st + ' computer');
    settle(book, c); if (twin) settle(book, twin);
    const name = 'Officer report' + (c.finished ? ' CORRECTED' : '') + '.pdf', page = pdfOf(allPage(c, everybody(c), !!c.finished), name), on = everybody(c).map(p => p.who), boss = w => nameKey(w) !== nameKey(c.oic || captain()); archive(c, page, name);
    print(c, 'all', places((Array.isArray(q.print) ? q.print : []).concat(['1'])), !!c.finished); mailOfficer(c, '', c.finished ? 'The officer report was sent again after a change.' : 'The run number is in and the officer report is ready.'); crewDue(c); c.had = on; c.finished = listSign(c); saveCall(book, c);
    return { ok: true, printed: c.printed || {}, sent: c.sent || '', told: c.told && c.told.all };
  });
}
/* ---- test pages for a station computer. Field Notes are never printed: they go to the folders and by email. ---- */
const PRINT_DAYS = 7, waitingPrints = () => JSON.parse(store().getProperty('PRINTS') || '[]').filter(p => p.made > Date.now() - PRINT_DAYS * DAY);
function addPrint(p) { return locked(() => { const l = waitingPrints(); l.push(Object.assign({ made: Date.now() }, p)); store().setProperty('PRINTS', JSON.stringify(l.slice(-25))); }); }
/* A station computer asks for its list every minute, so silence means it is off, asleep or has no internet. */
const awake = at => Date.now() - Number(CacheService.getScriptCache().get('desk ' + at) || 0) < 180000;
/* A tablet asks whether its papers really came out. Each id is the submission and the station, like "...:1". "done" is said only after that station computer handed every page to the printer. */
function printCheck(q) {
  const c = CacheService.getScriptCache(), said = {};
  (Array.isArray(q.ids) ? q.ids : []).slice(0, 10).forEach(id => { const m = /^([0-9a-f-]{36}):([12])$/.exec(String(id)); if (m) said[id] = c.get('printed ' + id) ? 'done' : c.get('waiting ' + id) ? (awake(m[2]) ? 'waiting' : 'asleep') : ''; }); return { ok: true, said: said };
}
/* What one waiting page looks like. Only for the station it was sent to. */
function paperFor(q) {
  if (q.attend) return draftPaper(q); if (q.call) return jobPaper(q);
  const st = stationOf(q), p = waitingPrints().filter(x => x.id === q.job && x.at === st)[0]; if (!st || !p) return { ok: true, gone: true };
  return { ok: true, html: sheetOf('PRINTER TEST', 'Station ' + st, '<p>If you can read this, ATLAS 46 can print here.</p>') };
}
function donePrint(id) { locked(() => store().setProperty('PRINTS', JSON.stringify(waitingPrints().filter(x => x.id !== id)))); }
function printedNow(q) { const st = stationOf(q); if (!st) return NO('Only a station computer prints.'); if (!q.call) { if (waitingPrints().some(x => x.id === q.job && x.at === st)) donePrint(q.job); return { ok: true }; } return locked(() => { const book = readCalls(callSheet(true)), c = book.list.filter(x => x.id === q.call)[0]; if (c) { const j = (c.jobs || []).filter(x => x.id === q.job)[0]; c.jobs = (c.jobs || []).filter(x => x.id !== q.job); if (j) (c.printed = c.printed || {})[j.kind + '@' + j.at] = 'done'; if (j && j.sub && !c.jobs.some(x => x.sub === j.sub && x.at === j.at)) CacheService.getScriptCache().put('printed ' + j.sub + ':' + j.at, '1', 21600); saveCall(book, c); } return { ok: true }; }); }

/* ---- paper. It replaces the fax, so a Station 2 sheet always prints at Station 1. Each station has its own printer, set on the Admin page of Home Base and kept in PRINTER_1 and PRINTER_2:
   an email address: the page is emailed to a printer that has its own address.   the word station: that station's computer prints it.   empty: nothing prints there by itself. ---- */
function printer(at) { const v = String(store().getProperty('PRINTER_' + at) || '').trim(); return isAddress(v) ? { kind: 'email', to: v } : { kind: v.toLowerCase() === 'station' ? 'station' : '' }; }
const isAddress = v => /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(v), places = l => ['1', '2'].filter(s => (Array.isArray(l) ? l : []).map(String).indexOf(s) >= 0);
/* sub: the tablet's submission, so that tablet can be told when its papers came out. */
function print(c, kind, at, fixed, sub) {
  c.printed = c.printed || {}; at.forEach(s => { delete c.printed[kind + '@' + s]; }); c.jobs = (c.jobs || []).filter(j => j.kind !== kind || at.indexOf(j.at) < 0);
  at.forEach(s => {
    const how = printer(s), slot = kind + '@' + s;
    if (!how.kind) c.printed[slot] = 'none';
    else if (how.kind === 'station') { c.jobs.push({ id: Utilities.getUuid(), kind: kind, at: s, fixed: !!fixed, sub: sub }); c.printed[slot] = 'waiting'; if (sub) CacheService.getScriptCache().put('waiting ' + sub + ':' + s, '1', 21600); }
    else try { MailApp.sendEmail({ to: how.to, name: 'ATLAS 46', subject: 'Attendance ' + (c.number || c.date), body: ' ', attachments: [paperPdf(c, kind, fixed, kind === '1' && c.stations[1].report ? 'Station 1 run report and attendance.pdf' : paperName(c, kind))] }); c.printed[slot] = 'emailed'; } catch (err) { console.error(err); c.printed[slot] = 'failed'; }
  });
}
/* ---- ADMIN: one panel, in three places. On an ATLAS tablet and on a station computer it takes the name and the ADMIN PASSWORD of somebody whose column D says Admin. In Master Control it takes the master key.
   The Admin password is not the officer PIN. It is made only in Master Control, because starter officer PINs are easy to guess and this page can change everybody's. ---- */
const RANKS = ['Chief', 'Deputy Chief', 'Captain', 'Lieutenant 1', 'Lieutenant 2', 'Lieutenant 3', 'Lieutenant 4'], roleWords = r => String(r[3]).split(',').map(w => w.trim()).filter(Boolean);
const rankOf = r => roleWords(r).filter(w => RANKS.indexOf(w) >= 0)[0] || (/^act/i.test(r[3]) ? 'Acting' : isOfficer(r) ? 'Officer' : ''), isAdmin = r => roleWords(r).some(w => /^admin$/i.test(w));
const easyPin = p => /^(.)\1+$/.test(p) || /^[A-Z](\d)\1+$/.test(p) || '0123456789'.indexOf(p) >= 0 || '9876543210'.indexOf(p) >= 0, pinText = v => String(v || '').trim().toUpperCase(), adminSlot = r => 'admin' + pinSlot(r);
const SWITCHES = { copies: 'COPIES_OFF', reminders: 'REMIND_OFF' };
function portalSetup(q) {
  const slot = 'pin admin ' + hash(String(q.key)), tries = CacheService.getScriptCache(), wrong = Number(tries.get(slot) || 0); if (wrong >= 5) return NO('Too many wrong PINs. Wait 15 minutes.');
  const me = memberRows().filter(r => named(r) === q.me && isAdmin(r) && isOfficer(r))[0]; if (!me) return NO('Only an ATLAS administrator can open this.');
  const had = JSON.parse(store().getProperty(adminSlot(me)) || 'null'); if (!had) return NO('You have no Admin password yet. Make one in Master Control, under Officers and settings.');
  if (scramble(had.salt, pinText(q.pin)) !== had.h) { tries.put(slot, String(wrong + 1), 900); return NO('That Admin password is not right.'); }
  const mine = 'tablet ' + hash(String(q.key)), at = stationOf(q);
  if (q.station === '1' || q.station === '2') { if (!at) return NO('This is a tablet, not a station computer.'); const no = locked(() => beStation(mine, q.station, false, named(me))); if (no) return no; }
  const no = change(q, named(me), false); if (no) return no;
  const all = store().getProperties(), on = {}; Object.keys(all).filter(k => k.indexOf('tablet ') === 0).forEach(k => { const t = JSON.parse(all[k]), m = /^STATION-([12])$/i.exec(t.name); if (m) on[m[1]] = { here: k === mine, off: !!t.off, seen: t.seen || 0, device: t.device || '' }; });
  return { ok: true, tablet: JSON.parse(all[mine]).name, stations: at ? on : null, office: office() };
}
/* Everything the panel shows. A PIN is never in it, only whether there is one. */
function office() {
  const all = store().getProperties(), yes = v => v === 'yes';
  const people = memberRows().filter(r => r[1]).map(r => { const p = JSON.parse(all[pinSlot(r)] || 'null'), a = isAdmin(r); return { who: named(r), rank: rankOf(r), backup: /backup/i.test(r[3]), admin: a, adminPin: a && !!all[adminSlot(r)], adminWeak: a && !!(JSON.parse(all[adminSlot(r)] || '{}').easy), pin: !p ? 'none' : p.easy ? 'starter' : 'own', on: p ? p.on : '', mail: isMail(r[2].toLowerCase()) }; });
  const off = people.filter(p => p.rank), few = (l, none) => l.length ? l.map(p => p.who).join(', ') : none;
  return { board: boardAll(), people: people, ranks: RANKS, printers: { 1: String(all.PRINTER_1 || ''), 2: String(all.PRINTER_2 || '') }, on: { copies: !yes(all.COPIES_OFF), reminders: !yes(all.REMIND_OFF), folders: yes(all.SHARE_OFFICERS) },
    facts: [['Captain', few(people.filter(p => p.rank === 'Captain'), 'NOBODY. Calls with no officer reach nobody.')], ['Backup for the Captain', few(people.filter(p => p.backup), 'Nobody yet')], ['Officers with no PIN', few(off.filter(p => p.pin === 'none'), 'None')], ['Officers still on a starter PIN', few(off.filter(p => p.pin === 'starter'), 'None')], ['Admin password', people.some(p => p.adminWeak) ? 'SHORT, for now. Change it in Master Control.' : people.some(p => p.adminPin) ? 'Good' : 'None yet'], ['Officers with no company email', few(off.filter(p => !p.mail), 'None')], ['Company forms', formState()], ['Folder of record', all.ARCHIVE ? 'On' : 'OFF. Nothing is being kept for the record.'], ['Field Notes past 60 days', yes(all.DELETE_EXPIRED) ? 'Deleted by themselves' : 'Only marked']] };
}
/* ---- the message board on the station screens. Kept in the Script Property BOARD, newest first. A message comes down by itself after its last day. ---- */
const BOARD_MAX = 6, boardAll = () => { const today = dayOf(Date.now()); return JSON.parse(store().getProperty('BOARD') || '[]').filter(m => !m.until || m.until >= today); };
const board = at => boardAll().filter(m => m.at === 'both' || m.at === at).sort((a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0));
function post(q, by) {
  return locked(() => {
    let l = boardAll(); const old = l.filter(m => m.id === q.id)[0];
    if (q.board === 'drop') { store().setProperty('BOARD', JSON.stringify(l.filter(m => m.id !== q.id))); return logged('MESSAGE BOARD', 'message taken down by ' + by); }
    const text = String(q.text || '').replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 300), until = String(q.until || ''); if (!text) return NO('Type the message first.');
    if (until && (!/^\d{4}-\d\d-\d\d$/.test(until) || until < dayOf(Date.now()))) return NO('The last day has already passed. Pick a later one.'); if (!old && l.length >= BOARD_MAX) return NO('The board holds ' + BOARD_MAX + ' messages. Take one down first.');
    const m = { id: old ? old.id : Utilities.getUuid(), text: text, at: q.at === '1' || q.at === '2' ? q.at : 'both', until: until, hot: q.hot === true, on: dayOf(Date.now()) };
    l = old ? l.map(x => x.id === old.id ? m : x) : [m].concat(l); store().setProperty('BOARD', JSON.stringify(l)); return logged('MESSAGE BOARD', (old ? 'message changed by ' : 'message posted by ') + by);
  });
}
/* One change from the panel. "master" is true only for Master Control. Every change is in the history, with who made it. */
function change(q, by, master) {
  if (q.board === 'post' || q.board === 'drop') return post(q, by);
  if (q.who) {
    const r = memberRows().filter(x => named(x) === q.who)[0]; if (!r) return NO('That name is not on the member list any more.');
    if (q.what === 'pin') {
      const pin = pinText(q.value); if (!isOfficer(r)) return NO('Give them a rank first.'); if (!/^[A-Z0-9]{4,6}$/.test(pin)) return NO('A PIN is 4 to 6 letters or numbers.');
      const had = store().getProperty(pinSlot(r)), salt = Utilities.getUuid(); store().setProperty(pinSlot(r), JSON.stringify({ salt: salt, h: scramble(salt, pin), on: dayOf(Date.now()), easy: easyPin(pin) })); forget(r);
      if (had) pinNews(r, 'Your officer PIN was changed by ' + by + '. Ask them for the new one, or set your own: press Set or forgot my PIN.'); return logged(q.who, 'PIN set by ' + by);
    }
    if (q.what === 'nopin') { store().deleteProperty(pinSlot(r)); forget(r); pinNews(r, 'Your officer PIN was cleared by ' + by + '. To set a new one, press Set or forgot my PIN on any ATLAS 46 screen that asks for it.'); return logged(q.who, 'PIN cleared by ' + by); }
    if (q.what === 'rank') {
      const v = String(q.value || ''); if (v && v !== 'Acting' && v !== 'Officer' && RANKS.indexOf(v) < 0) return NO('Pick a rank from the list.'); if (!v && isAdmin(r)) return NO('They are an administrator. Take that away in Master Control first.');
      return locked(() => {
        /* One person to a rank. Whoever had it stays an officer until somebody says otherwise. */
        if (RANKS.indexOf(v) >= 0) memberRows().forEach(o => { if (named(o) !== q.who && roleWords(o).indexOf(v) >= 0) setRole(o, ['Yes'].concat(roleWords(o).slice(1).filter(w => w !== v))); });
        setRole(r, v ? [v === 'Acting' ? 'Acting' : 'Yes'].concat(RANKS.indexOf(v) >= 0 ? [v] : [], q.backup ? ['Backup'] : [], isAdmin(r) ? ['Admin'] : []) : []); if (!v) store().deleteProperty(pinSlot(r)); if (v === 'Captain') shareAgain(); return logged(q.who, (v || 'not an officer') + (v && q.backup ? ' and backup for the Captain' : '') + ', set by ' + by);
      });
    }
    if (!master) return NO('Only Master Control can do that.');
    if (q.what === 'admin') return locked(() => { if (q.value && !isOfficer(r)) return NO('Give them a rank first.'); setRole(r, roleWords(r).filter(w => !/^admin$/i.test(w)).concat(q.value ? ['Admin'] : [])); if (!q.value) store().deleteProperty(adminSlot(r)); return logged(q.who, (q.value ? 'made an administrator by ' : 'no longer an administrator, by ') + by); });
    if (q.what === 'adminpin') {
      const pin = pinText(q.value); if (!isAdmin(r)) return NO('Make them an administrator first.'); if (!/^[A-Z0-9]{4,12}$/.test(pin) || easyPin(pin)) return NO('An Admin password is 4 to 12 letters or numbers, and not one like 1111.');
      const salt = Utilities.getUuid(); store().setProperty(adminSlot(r), JSON.stringify({ salt: salt, h: scramble(salt, pin), on: dayOf(Date.now()), easy: pin.length < 6 })); return logged(q.who, 'Admin password set by ' + by);
    }
    return NO('Unknown request.');
  }
  if (q.printer === '1' || q.printer === '2') { const v = String(q.value || '').trim(); if (v && v !== 'station' && !isAddress(v)) return NO('That is not an email address.'); store().setProperty('PRINTER_' + q.printer, v); return logged('STATION-' + q.printer, (v === 'station' ? 'its computer prints' : v ? 'prints by email' : 'printing turned off') + ', by ' + by); }
  if (q.test === '1' || q.test === '2') { const how = printer(q.test); if (!how.kind) return NO('Station ' + q.test + ' has no printer set.'); if (how.kind === 'station') { addPrint({ id: Utilities.getUuid(), at: q.test, test: true }); return null; } MailApp.sendEmail({ to: how.to, name: 'ATLAS 46', subject: 'ATLAS 46 test page', body: ' ', attachments: [pdfOf(sheetOf('PRINTER TEST', 'Station ' + q.test, '<p>If you can read this, ATLAS 46 can print here.</p>'), 'Test page.pdf')] }); return null; }
  if (SWITCHES[q.turn]) { store().setProperty(SWITCHES[q.turn], q.value ? 'no' : 'yes'); return logged('SETTINGS', (q.turn === 'copies' ? 'emailed copies' : 'Captain reminders') + (q.value ? ' on' : ' off') + ', by ' + by); }
  if (q.turn === 'folders') { if (q.value) turnOnSharing(); else turnOffSharing(); return logged('SETTINGS', 'officers open their call folders: ' + (q.value ? 'on' : 'off') + ', by ' + by); }
  return null;
}
const logged = (who, what) => { note(store(), who, what); return null; }, forget = r => { CacheService.getScriptCache().put('code ' + pinSlot(r), '', 1); };
function pinNews(r, text) { const to = r[2].toLowerCase(); if (isMail(to)) try { send({ to: to, subject: 'Your ATLAS 46 PIN was changed', title: 'Your officer PIN was changed', lead: text }); } catch (err) { console.error(err); } }
/* The folder for calls with nobody in charge follows the Captain. */
function shareAgain() { if (store().getProperty('SHARE_OFFICERS') === 'yes') try { shareWith(officerFolder(''), captain()); } catch (err) { console.error(err); } }
function setRole(r, l) { calm('Values', 'update', { values: [[l.join(', ')]] }, r.sheet, 'D' + r.row, { valueInputOption: 'RAW' }); r[3] = l.join(', '); }
/* Makes one computer Station 1 or Station 2. Two computers can never be the same station. With "swap" the two trade places. Runs inside the lock. */
function beStation(slot, to, swap, who) {
  const p = store(), all = p.getProperties(), t = JSON.parse(all[slot]), was = t.name, name = 'STATION-' + to; if (was.toUpperCase() === name) return null;
  const other = Object.keys(all).filter(k => /^(tablet|code) /.test(k) && k !== slot && JSON.parse(all[k]).name.toUpperCase() === name)[0];
  if (other && !(swap && other.indexOf('tablet ') === 0)) return NO('Station ' + to + ' is already on another computer. Use Master Control to swap them or remove the old one.');
  if (other) { const o = JSON.parse(all[other]); o.name = was; p.setProperty(other, JSON.stringify(o)); note(p, name, 'now ' + was + ', by ' + who); }
  t.name = name; p.setProperty(slot, JSON.stringify(t)); note(p, was, 'now ' + name + ', by ' + who); return null;
}
/* ---- everybody on a sheet gets the same page that prints, so nobody can be added or taken off without others seeing it. After a change, the people on the old sheet get the new one too. Addresses are hidden. ---- */
const nameKey = who => split(who)[1].toLowerCase();
/* ONE EMAIL FOR EACH PERSON ON A CALL. Jason, 1 January 2027: several sheets can come in for the same call, and nobody should get one email for each. A sheet does not send an email. It starts a clock: 30 minutes after the last sheet (two hours after the first at most) everybody on any of them gets one email, with the whole list and every sheet attached. MAIL_WAIT is the minutes, if somebody wants another number.
   After that, nobody is emailed again about that call unless who was on it, or where, really changed. Then it says CORRECTED, and goes to the people on the last copy too, so nobody can be added or taken off unseen.
   Google cannot wake this program up by itself here, so the clock is looked at when a station screen asks for news, which is every minute. */
const crewWait = () => { const v = store().getProperty('MAIL_WAIT'); return (v === null || v === '' || isNaN(Number(v)) ? 30 : Number(v)) * 60000; };
const filed = c => ({ stations: c.stations, reports: Object.keys(c.reports).filter(k => c.reports[k].paper).reduce((o, k) => { o[k] = { tablet: c.reports[k].tablet, people: c.reports[k].paper.people }; return o; }, {}) }); /* only what was submitted */
const crewSign = l => hash(JSON.stringify(l.map(p => nameKey(p.who) + '|' + p.units.slice().sort().join()).sort())).slice(0, 16);
/* Who gets it. The officer in charge has their own email, with the link to the folder. Whoever filed a sheet gets a copy too. */
function crewTo(c, all) {
  const boss = nameKey(c.oic || captain()), rows = memberRows(), seen = {}, to = [], missing = [], by = Object.keys(c.stations).map(s => c.stations[s].by).concat(Object.keys(c.reports).filter(k => c.reports[k].paper && c.reports[k].paper.people.length).map(k => c.reports[k].paper.writer || c.reports[k].paper.by));
  by.concat(all.map(p => p.who), c.mailed ? c.mailed.who : []).filter(Boolean).forEach(who => { const k = nameKey(who); if (k === boss || seen[k]) return; seen[k] = 1; const m = rows.filter(r => r[1].toLowerCase() === k && isMail(r[2].toLowerCase()))[0]; if (!m) missing.push(who); else if (to.indexOf(m[2].toLowerCase()) < 0) to.push(m[2].toLowerCase()); });
  return { to: to, missing: missing };
}
function crewDue(c) {
  c.told = c.told || {}; if (store().getProperty('COPIES_OFF') === 'yes') { c.told.all = { sent: 0, missing: [], off: true }; delete c.mailAt; return; }
  const all = everybody(filed(c)); if ((c.mailed ? c.mailed.sign : '') === crewSign(all) || (!all.length && !c.mailed)) { delete c.mailAt; delete c.mailFrom; if (c.told.all && c.told.all.later) c.told.all = c.mailed ? c.mailed.told : undefined; return; }
  delete c.mailTries; const now = Date.now(), wait = crewWait(); c.mailFrom = c.mailFrom || now; c.mailAt = Math.min(now + wait, c.mailFrom + 4 * wait); c.told.all = { later: true, off: true, sent: 0, missing: crewTo(c, all).missing, minutes: Math.max(1, Math.round((c.mailAt - now) / 60000)) }; /* off: screens from before 1.21.5 then say nothing */
  const p = store(), first = Number(p.getProperty('MAIL_AT')) || 0; if (!first || c.mailAt < first) p.setProperty('MAIL_AT', String(c.mailAt));
}
function crewMail() {
  const p = store(), at = Number(p.getProperty('MAIL_AT')) || 0; if (!at || at > Date.now()) return; const lock = LockService.getScriptLock(); if (!lock.tryLock(1500)) return; /* a sheet is coming in. The next look is in a minute. */
  try {
    const id = callSheet(false); if (!id) return p.deleteProperty('MAIL_AT'); const book = readCalls(id), now = Date.now();
    book.list.filter(c => c.mailAt && c.mailAt <= now).slice(0, 5).forEach(c => {
      const all = everybody(filed(c)), sign = crewSign(all), was = c.mailed, who = crewTo(c, all), fixed = !!was, gone = (was ? was.who : []).filter(w => !all.some(x => nameKey(x.who) === nameKey(w))), what = [c.number, c.address || (c.cad ? 'CAD ' + c.cad : '')].filter(Boolean).join(', ') || 'a call';
      delete c.mailAt; if (!inUse(c) || (was && was.sign === sign)) { delete c.mailFrom; return saveCall(book, c); }
      /* Written down as sent first. If Google stops in the middle, an email can be missed, which the screen shows, but never sent twice. */
      delete c.mailFrom; c.told = c.told || {}; c.told.all = { sent: who.to.length, missing: who.missing }; c.mailed = { sign: sign, who: all.map(x => x.who), told: c.told.all }; saveCall(book, c);
      try {
        const sheets = kindsOf(c).filter(k => k === '1' || k === '2' || (k.charAt(0) === 'a' && c.reports[k.slice(2)].paper.people.length)).map(k => { const n = paperName(c, k); return paperPdf(c, k, false, n, true); });
        if (who.to.length) send({ to: who.to[0], bcc: who.to.slice(1).join(','), subject: (fixed ? 'CORRECTED: ' : '') + 'Who is on the attendance for ' + what, attachments: sheets, title: fixed ? 'Corrected attendance' : 'Attendance for this call',
          lead: 'This is everybody on the call, from every sheet that was filed. Please check that you are listed in the right place.', facts: [['Call', c.number || 'No run number yet'], ['Date', usDate(c.date)], ['Location', c.address || (c.cad ? 'CAD ' + c.cad : '')], ['People listed', all.length + ', each counted once']], warn: gone.length ? 'Taken off since the last copy: ' + gone.join(', ') + '.' : '',
          lists: [['Everybody on this call', all.map(x => x.who + ': ' + (x.units.join(' and ') || 'no unit'))]], foot: 'You are getting this because your name is on this attendance, was on the last copy, or your line number was used to file it. If something is wrong, tell an officer.' });
      } catch (err) { console.error(err); c.mailTries = (c.mailTries || 0) + 1; if (was) c.mailed = was; else delete c.mailed; c.told.all = { sent: 0, missing: who.missing, failed: true }; if (c.mailTries < 5) c.mailAt = now + 600000; saveCall(book, c); }
    });
    const left = book.list.map(c => c.mailAt).filter(Boolean); if (left.length) p.setProperty('MAIL_AT', String(Math.min.apply(null, left))); else p.deleteProperty('MAIL_AT');
  } finally { lock.releaseLock(); }
}
/* ---- every email looks the same. o: to, bcc, reply, subject, title, lead, warn, facts [[name, value]], link [words, address], lists [[title, [lines]]], foot, attachments. A plain copy goes along for readers that show no design. ---- */
const SITE = 'https://atlas46.ahco1.com/';
function send(o) {
  const F = 'font-family:Arial,Helvetica,sans-serif;', lines = t => esc(t).replace(/\r?\n/g, '<br>'), facts = (o.facts || []).filter(x => x[1]), lists = (o.lists || []).filter(x => x[1].length);
  const html = '<!DOCTYPE html><html><body style="margin:0;padding:0;background:#eef0f2"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef0f2"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #d5d9dd">' +
    '<tr><td style="background:#10161a;border-bottom:4px solid #c8202c;padding:14px 20px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="' + SITE + 'icons/division-of-fire.png" width="52" height="52" alt="" style="display:block;border:0"></td><td style="padding-left:14px;' + F + 'color:#ffffff"><div style="font-size:17px;font-weight:bold">ATLAS 46</div><div style="font-size:13px;color:#c9d1d6">Annandale Hose Company No. 1</div></td></tr></table></td></tr>' +
    '<tr><td style="padding:24px 24px 8px;' + F + 'color:#1b2227;font-size:15px;line-height:1.5"><h1 style="margin:0 0 12px;font-size:21px;line-height:1.25;color:#10161a">' + esc(o.title) + '</h1>' + (o.lead ? '<p style="margin:0 0 16px">' + lines(o.lead) + '</p>' : '') + (o.code ? '<p style="margin:0 0 16px;font-size:30px;font-weight:bold;letter-spacing:4px">' + esc(o.code) + '</p>' : '') +
    (o.warn ? '<p style="margin:0 0 16px;padding:10px 14px;background:#fff4e0;border-left:4px solid #d98200">' + lines(o.warn) + '</p>' : '') +
    (facts.length ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border-top:1px solid #d5d9dd">' + facts.map(x => '<tr><td width="38%" style="padding:8px 8px 8px 0;border-bottom:1px solid #e6e9eb;color:#55616a;font-size:14px;vertical-align:top;' + F + '">' + esc(x[0]) + '</td><td style="padding:8px 0;border-bottom:1px solid #e6e9eb;font-size:15px;font-weight:bold;' + F + '">' + lines(x[1]) + '</td></tr>').join('') + '</table>' : '') +
    (o.link ? '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr><td style="background:#c8202c"><a href="' + esc(o.link[1]) + '" style="display:inline-block;padding:13px 26px;color:#ffffff;font-weight:bold;font-size:16px;text-decoration:none;' + F + '">' + esc(o.link[0]) + '</a></td></tr></table>' : '') +
    lists.map(x => '<p style="margin:0 0 6px;font-weight:bold">' + esc(x[0]) + '</p><ul style="margin:0 0 16px;padding-left:20px">' + x[1].map(t => '<li style="margin:0 0 4px">' + esc(t) + '</li>').join('') + '</ul>').join('') + '</td></tr>' +
    '<tr><td style="padding:12px 24px 20px;' + F + 'color:#55616a;font-size:12px;line-height:1.5;border-top:1px solid #e6e9eb">' + (o.foot ? lines(o.foot) + '<br><br>' : '') + 'Sent automatically by ATLAS 46. The official report is the one filed in the RMS.</td></tr></table></td></tr></table></body></html>';
  const text = [o.title, o.lead, o.code, o.warn, facts.map(x => x[0] + ': ' + x[1]).join('\r\n'), o.link ? o.link[0] + ':\r\n' + o.link[1] : '', lists.map(x => x[0] + '\r\n' + x[1].map(t => '- ' + t).join('\r\n')).join('\r\n\r\n'), o.foot, 'Sent automatically by ATLAS 46. The official report is the one filed in the RMS.'].filter(Boolean).join('\r\n\r\n') + '\r\n';
  const m = { to: o.to, name: 'ATLAS 46', subject: o.subject, body: text, htmlBody: html, attachments: o.attachments || [] }; if (o.bcc) m.bcc = o.bcc; if (o.reply) m.replyTo = o.reply; MailApp.sendEmail(m);
}
/* ---- THE FOLDER OF RECORD. A copy of everything as it was submitted, one after another: station sheets, call reports, officer reports and Field Notes. It is apart from the folders officers work from. Moving a call to another officer, fixing it or deleting it there changes nothing here.
   Nothing here is ever replaced, moved or deleted by this program, with one exception: "latest" is the newest Field Notes as they come in, in case nobody presses Submit. The Script Property ARCHIVE is the folder's ID. Officers cannot open it.
   If a copy cannot be saved, the call is marked and it is tried again every hour. ---- */
function recordFolder(c) {
  const year = inside(DriveApp.getFolderById(store().getProperty('ARCHIVE')), String(c.date).slice(0, 4)); let f = null; if (c.kept.folder) try { f = DriveApp.getFolderById(c.kept.folder); if (f.isTrashed()) f = null; } catch (err) { f = null; }
  const title = callName(c); if (!f) { f = year.createFolder(title); c.kept.folder = f.getId(); } else if (f.getName() !== title) f.setName(title); return f;
}
function archive(c, page, name) {
  if (!store().getProperty('ARCHIVE')) return; c.kept = c.kept || {};
  try { const f = recordFolder(c), n = (c.kept.n || 0) + 1; f.createFile(page.copyBlob().setName(('0' + n).slice(-2) + ' ' + name)); c.kept.n = n; }
  catch (err) { console.error(err); c.kept.failed = true; }
}
function archiveLatest(c, rid, folder, sum) {
  if (!store().getProperty('ARCHIVE')) return; c.kept = c.kept || {}; const had = (c.kept.notes = c.kept.notes || {})[rid] || {}; if (had.sum === sum) return;
  try {
    const now = notesIn(folder, NOTES); if (!now.hasNext()) return; const pdf = now.next().getBlob(), f = recordFolder(c), name = 'Field Notes ' + clean(c.reports[rid].tablet, 30) + ', latest.pdf'; let old = null; if (had.file) try { old = DriveApp.getFileById(had.file); if (old.isTrashed()) old = null; } catch (err) { old = null; }
    if (old) Drive.Files.update({}, had.file, pdf, { supportsAllDrives: true }); else had.file = f.createFile(pdf.setName(name)).getId(); had.sum = sum; c.kept.notes[rid] = had;
  } catch (err) { console.error(err); c.kept.failed = true; }
}
/* Copies that did not make it are saved again from what is on the call now. */
function mend(all) {
  const p = store(), hour = String(Math.floor(Date.now() / 36e5)); if (!p.getProperty('ARCHIVE') || p.getProperty('MENDED') === hour || !all.some(c => c.kept && c.kept.failed)) return; p.setProperty('MENDED', hour);
  locked(() => { const book = readCalls(callSheet(true)); book.list.filter(c => c.kept && c.kept.failed && inUse(c)).slice(0, 10).forEach(c => {
    c.kept.failed = false; kindsOf(c).forEach(k => { const n = paperName(c, k).replace('.pdf', ', saved again.pdf'); archive(c, paperPdf(c, k, false, n, k === '1'), n); });
    Object.keys(c.reports).forEach(k => { if (c.kept.notes) delete c.kept.notes[k].sum; try { archiveLatest(c, k, DriveApp.getFolderById(c.reports[k].folder), 'again'); } catch (err) { console.error(err); c.kept.failed = true; } }); saveCall(book, c);
  }); });
}
const callOf = rid => { const id = callSheet(false); return id ? readCalls(id).list.filter(c => c.reports[rid])[0] : null; };
/* Submit on a tablet: full Field Notes, or only the attendance and run report. Jason, 1 January 2027: every tablet works the way Station 1 does. The notes, the attendance and the run report go to the call folder and the folder of record, and the officer in charge gets the link.
   The attendance and the run report print at Station 1, and everybody on the attendance is emailed it, by themselves. Station 2 prints only when picked (q.at). What did not change is not printed or emailed again. Field Notes never print. */
function submitted(q, file, folder) {
  const rid = q.folder.id, v = String(q.sum || ''); let mine = null, told = false;
  const done = locked(() => {
    const id = callSheet(false), book = id && readCalls(id), c = book && book.list.filter(x => x.reports[rid])[0];
    if (!c) { const at = store().getProperty('ARCHIVE'); if (at && file) inside(inside(DriveApp.getFolderById(at), dayOf(Date.now()).slice(0, 4)), 'Field Notes with no address or number').createFile(file.getBlob().setName(folder.getName() + '.pdf')); return { how: 'loose', paper: {} }; }
    const x = c.reports[rid], did = x.did = x.did || {}, at = q.at && q.at.length ? places(q.at) : [], same = v && x.filed === v && !x.half, short = o => hash(JSON.stringify(o)).slice(0, 16), out = {}, name = clean(x.tablet, 30);
    if (!same) { if (file) archive(c, file.getBlob(), 'Field Notes ' + name + '.pdf'); x.paper = { people: x.people, report: x.form || null, by: x.by, writer: x.writer || '' }; x.filed = v; x.half = 1; }
    const p = x.paper, marks = { a: p.people.length ? short([p.by, p.people.map(m => m.who + '|' + m.unit).sort()]) : '', f: p.report ? short(p.report) : '' }; settle(book, c); if (file) mine = mirror(c, rid, file);
    ['a', 'f'].forEach(k => {
      if (!marks[k]) return; const kind = k + ':' + rid, differs = was => !!was && was !== marks[k], title = fixed => (k === 'a' ? 'Attendance ' : 'Call report ') + name + (fixed ? ' CORRECTED' : '') + '.pdf';
      if (did[k] !== marks[k]) { const n = title(did[k]); archive(c, paperPdf(c, kind, !!did[k], n), n); did[k] = marks[k]; }
      if (k === 'a' && did.mailed !== marks.a) { told = true; did.mailed = marks.a; }
      ['1', '2'].forEach(s => {
        const slot = 'p' + k + s; if (at.indexOf(s) < 0 && (s !== '1' || did[slot] === marks[k])) return;
        print(c, kind, [s], differs(did[slot]), q.id); const w = c.printed[kind + '@' + s]; if (w !== 'failed' && w !== 'none') did[slot] = marks[k]; out[s] = w === 'waiting' && !awake(s) ? 'asleep' : w;
      });
    });
    crewDue(c); if (!same) mailOfficer(c, '', (x.quick ? 'The attendance and run report from ' : 'Field Notes from ') + x.tablet + (x.quick ? ' were submitted. There are no Field Notes for it.' : ' were submitted.')); delete x.half; saveCall(book, c);
    return { how: same ? 'same' : c.sent === 'yes' ? 'officer' : c.sent, paper: out, told: told && c.told && c.told.all || null };
  });
  if (mine) copyPhotos(folder, mine); /* outside the lock, because a call with many photos takes a while */
  return done;
}
/* The notes in the call folder are a COPY, made on Submit. The working notes stay in the uploads drive, where only the tablets and Jason reach them, because Google does not let this account move folders from one shared drive to another. */
const slotOf = rid => 'mirror ' + rid;
const mirrorOf = rid => { const id = store().getProperty(slotOf(rid)); try { const f = id && DriveApp.getFolderById(id); return f && !f.isTrashed() ? f : null; } catch (err) { return null; } };
function dropMirror(rid) { const f = mirrorOf(rid); if (f) f.setTrashed(true); store().deleteProperty(slotOf(rid)); }
function mirror(c, rid, file) {
  const f = DriveApp.getFolderById(c.folder), name = 'Field Notes, ' + clean(c.reports[rid].tablet, 30); let m = mirrorOf(rid);
  if (m && !under(m, f)) try { m.moveTo(f); } catch (err) { console.error(err); dropMirror(rid); m = null; }
  if (!m) { m = f.createFolder(name); store().setProperty(slotOf(rid), m.getId()); }
  if (file) { const had = m.getFilesByName(NOTES), blob = file.getBlob().setName(NOTES); if (had.hasNext()) Drive.Files.update({}, had.next().getId(), blob, { supportsAllDrives: true }); else m.createFile(blob); }
  return m;
}
/* Photos already copied are left alone. One deleted on the tablet is taken out of the copy too. */
function copyPhotos(from, to) {
  const all = d => { const l = {}, f = d.getFiles(); while (f.hasNext()) { const x = f.next(); if (!x.isTrashed() && x.getName() !== NOTES && x.getName() !== 'Report.pdf') l[x.getName()] = x; } return l; }, a = all(from), b = all(to);
  Object.keys(b).forEach(n => { if (!a[n] || a[n].getSize() !== b[n].getSize()) { b[n].setTrashed(true); delete b[n]; } }); Object.keys(a).forEach(n => { if (!b[n]) a[n].makeCopy(n, to); });
}
/* Run once at go-live, with the Script Property ARCHIVE_FOR set to the one person who may read it. The folder sits in this account's own Drive, outside the uploads drive, so adding officers there never opens it. */
function makeArchive() {
  const p = store(), who = String(p.getProperty('ARCHIVE_FOR') || ''); if (p.getProperty('ARCHIVE')) { console.log('There is one already.'); return; } if (!isMail(who)) throw new Error('Set ARCHIVE_FOR to a company address first.');
  const f = DriveApp.createFolder('ATLAS 46 folder of record'); p.setProperty('ARCHIVE', f.getId()); Drive.Permissions.create({ role: 'reader', type: 'user', emailAddress: who }, f.getId(), { supportsAllDrives: true, sendNotificationEmail: false }); console.log('Made. Only ' + who + ' and this account can open it.');
}

/* The officer in charge gets the attendance and what to check. Never the field notes themselves: those are only in the folder. */
const HOWTO = 'On an ATLAS 46 tablet or either station computer, press Officer in charge, pick the call and use your PIN.';
/* A call nobody has claimed is not left in one inbox. Once a day, from the day after the call, the Captain gets ONE email listing every such call. From the second day the backup gets it too: whoever has the word Backup in column D, like "Yes, Backup".
   It stops by itself when the calls are claimed. The station computers ask for the list every minute, so this needs no timer. */
function remind(all) {
  const p = store(), today = dayOf(Date.now()); if (p.getProperty('REMIND_OFF') === 'yes') return; if (p.getProperty('REMINDED') === today || Number(Utilities.formatDate(new Date(), 'America/New_York', 'HH')) < 8) return; /* not in the middle of the night */
  const age = c => Math.round((Date.parse(today) - Date.parse(c.date)) / DAY), l = all.filter(c => !c.oic && inUse(c) && age(c) >= 1).sort((a, b) => a.date.localeCompare(b.date)); if (!l.length) return;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(2000)) return;
  try {
    if (p.getProperty('REMINDED') === today) return; p.setProperty('REMINDED', today);
    const rows = memberRows(), to = rows.filter(r => /captain/i.test(r[3]) || (/backup/i.test(r[3]) && l.some(c => age(c) >= 2))).map(r => r[2].toLowerCase()).filter((m, n, a) => isMail(m) && a.indexOf(m) === n); if (!to.length) return;
    send({ to: to.join(','), subject: (l.length === 1 ? '1 call still needs' : l.length + ' calls still need') + ' an officer', title: l.length === 1 ? '1 call still needs an officer' : l.length + ' calls still need an officer', lead: 'Nobody is in charge of ' + (l.length === 1 ? 'this call' : 'these calls') + ' yet. Any officer can claim one, or pass it to the right officer.', lists: [['Waiting for an officer', l.map(c => [usDate(c.date), c.number ? 'AHCO call ' + c.number : c.cad ? 'CAD ' + c.cad : 'no run number yet', c.address].filter(Boolean).join(', '))], ['What to do', [HOWTO]]], foot: 'This comes once a day until every call has an officer.' });
  } finally { lock.releaseLock(); }
}
/* The officer who had the call is told when somebody else moves it. */
function tellMoved(c, was, by) {
  const m = memberRows().filter(r => named(r) === was)[0], to = m ? m[2].toLowerCase() : ''; if (!isMail(to) || was === by) return;
  try { send({ to: to, subject: 'A call was moved to another officer', title: 'A call was moved to another officer', lead: by + ' put ' + c.oic + ' in charge. You were in charge before, and the call folder moved with it.', facts: [['Call', c.number || 'No run number yet'], ['Date', usDate(c.date)], ['Location', c.address], ['Now in charge', c.oic]], foot: 'If that is wrong: ' + HOWTO }); } catch (err) { console.error(err); }
}
function mailOfficer(c, by, news) {
  const people = memberRows(), mailFor = w => { const r = people.filter(x => named(x) === w)[0], a = r ? r[2].toLowerCase() : ''; return isMail(a) ? a : ''; }, own = c.oic ? mailFor(c.oic) : '', to = own || mailFor(captain()); if (!to) { c.sent = 'no email'; return; }
  const all = everybody(c), check = all.filter(p => p.clash).map(p => p.who + ' is listed on ' + p.units.join(' and ')), label = c.number || (c.cad ? 'CAD ' + c.cad : 'with no run number yet'), st = s => c.stations[s] ? c.stations[s].people.length + ' listed, by ' + c.stations[s].by : 'Not in yet';
  try {
    const open = store().getProperty('SHARE_OFFICERS') === 'yes' && c.shared === 'yes' && (own || !c.oic), yr = String(c.date).slice(0, 4);
    send({ to: to, subject: (own ? 'Your call folder: ' : c.oic ? 'Cannot reach the officer: ' : 'Needs an officer: ') + yr + ', AHCO call ' + label + ', ' + usDate(c.date), title: own ? 'Your call folder' : c.oic ? 'The officer cannot be reached' : 'This call needs an officer',
      attachments: open ? [] : [pdfOf(allPage(c, all), 'Officer report.pdf')],
      lead: (news ? news + '\r\n' : '') + (own ? 'You are the officer in charge of this call.' + (by && by !== c.oic ? ' ' + by + ' passed it to you.' : '') : c.oic ? c.oic + ' is in charge of this call but has no company email on the member list, so this came to you as Captain. Please get it to them.' : 'No officer in charge is named, so it came to you as Captain. Any officer can claim it, or you can pass it on.'),
      facts: [['Year', yr], ['AHCO call number', c.number || 'Not entered yet'], ['Date', usDate(c.date)], ['Address', c.address], ['Station 1 attendance', st('1')], ['Attendance from a tablet', sheetsIn(c).join('; ')], ['Call report (Form 14)', formsIn(c).length ? 'In the folder, from ' + formsIn(c).join(' and ') : 'Not in yet'], ['Station 2 attendance', st('2')], ['Field Notes', notesOf(c).join(', ') || 'None yet'], ['People', all.length + ', each counted once']],
      link: open ? ['Open the call folder', 'https://drive.google.com/drive/folders/' + c.folder] : null, warn: open ? '' : 'The call folder is not open to officers yet. The attendance is attached.', lists: [['Check before you file in the RMS', check]], foot: (open ? 'Sign in with this company address to open the folder. It always holds the newest copy of everything.\r\n' : '') + (own ? 'Not your call? ' : '') + HOWTO });
    c.sent = own ? 'yes' : 'captain';
  } catch (err) { console.error(err); c.sent = 'failed'; }
}

/* ---- officer PINs. Column D of the member sheet says who has one: Yes for a line officer, Acting for an acting officer. Take the word out and the PIN stops working at once.
   Each person sets their own, with a code sent to their company email. Only a scrambled copy is kept, so nobody can look one up. A forgotten PIN is just set again. ---- */
/* The Captain is whoever has the word Captain in column D, like "Yes, Captain". A call with nobody in charge goes to the Captain, who passes it to the right officer. */
const captain = () => { const r = memberRows().filter(x => /captain/i.test(x[3]))[0]; return r ? named(r) : ''; };
const isOfficer = r => /^(y|act|capt)/i.test(r[3]), pinSlot = r => 'pin ' + hash(r[1].toLowerCase()).slice(0, 32); /* by name, so somebody with two line numbers has one PIN */
const scramble = (salt, pin) => { let h = salt + pin; for (let n = 0; n < 200; n++) h = hash(salt + h); return h; };
const NO = message => ({ ok: false, why: 'server', message: message });
function askPin(q) {
  const slot = 'pin ' + hash(String(q.key)), tries = CacheService.getScriptCache(), wrong = Number(tries.get(slot) || 0); if (wrong >= 5) return { no: NO('Too many wrong PINs. Wait 15 minutes.') };
  const me = memberRows().filter(r => named(r) === q.me && isOfficer(r))[0]; if (!me) return { no: NO('Pick your name from the officers.') };
  const had = JSON.parse(store().getProperty(pinSlot(me)) || 'null'); if (!had) return { no: NO('You have not set a PIN yet. Press Set or forgot my PIN.') };
  if (scramble(had.salt, pinText(q.pin)) !== had.h) { tries.put(slot, String(wrong + 1), 900); return { no: NO('That PIN is not right.') }; }
  return { me: named(me) };
}
function pinCode(q) {
  const me = memberRows().filter(r => named(r) === q.me && isOfficer(r))[0]; if (!me) return NO('Pick your name from the officers.');
  const to = me[2].toLowerCase(), c = CacheService.getScriptCache(), slot = pinSlot(me), n = Number(c.get('sent ' + slot) || 0); if (!isMail(to)) return NO('You have no company email on the member list, so a code cannot be sent.');
  if (n >= 3) return NO('Three codes were sent already. Wait 15 minutes.');
  const code = String(parseInt(hash(Utilities.getUuid()).slice(0, 12), 16) % 900000 + 100000); c.put('sent ' + slot, String(n + 1), 900); c.put('code ' + slot, code + ' 0', 900);
  send({ to: to, subject: 'Your ATLAS 46 PIN code', title: 'Your PIN code', lead: 'Your code is ' + code + '. Type it on the ATLAS 46 screen to set your officer PIN. It works for 15 minutes.', code: code, foot: 'If you did not ask for this, ignore it. Your PIN has not changed. Never give this code to anybody.' });
  return { ok: true };
}
function pinSet(q) {
  const me = memberRows().filter(r => named(r) === q.me && isOfficer(r))[0], pin = pinText(q.pin); if (!me) return NO('Pick your name from the officers.');
  if (!/^[A-Z0-9]{4,6}$/.test(pin)) return NO('A PIN is 4 to 6 letters or numbers.'); if (easyPin(pin)) return NO('That one is too easy to guess. Pick another.');
  const c = CacheService.getScriptCache(), slot = pinSlot(me), had = String(c.get('code ' + slot) || '').split(' '); if (!had[0] || Number(had[1]) >= 5) return NO('That code is too old. Ask for a new one.');
  if (had[0] !== String(q.code || '').trim()) { c.put('code ' + slot, had[0] + ' ' + (Number(had[1]) + 1), 900); return NO('That code is not right.'); }
  const salt = Utilities.getUuid(); store().setProperty(slot, JSON.stringify({ salt: salt, h: scramble(salt, pin), on: dayOf(Date.now()) })); c.put('code ' + slot, '', 1);
  try { send({ to: me[2].toLowerCase(), subject: 'Your ATLAS 46 PIN was set', title: 'Your officer PIN was set', lead: 'Your officer PIN was set today. If this was not you, set it again right away and tell the officer who runs ATLAS 46.' }); } catch (err) { console.error(err); }
  return { ok: true };
}
/* An officer signs the Field Notes on a tablet. The signature covers the notes as they are now: "sum" is the time of their last change. Changed notes no longer match, so they go back to not signed. */
function sign(q) {
  if (stationOf(q) || !isId(q.report) || !/^\d{12,15}$/.test(String(q.sum))) return NO('The notes could not be signed. Try again.');
  const p = askPin(q); if (p.no) return p.no; const s = { who: p.me, sum: String(q.sum), on: dayOf(Date.now()) };
  store().setProperty('signed ' + q.report, JSON.stringify(s)); return { ok: true, who: s.who, on: s.on };
}

/* An officer puts somebody else in charge, with their own PIN. */
const named = r => words(r[0] + ' ' + r[1], 60).trim();
function officer(q) {
  const p = askPin(q); if (p.no) return p.no; const to = memberRows().filter(r => named(r) === q.to)[0]; if (!to) return NO('Pick the new officer from the list.');
  return locked(() => {
    const id = callSheet(false), book = id && readCalls(id), call = book && book.list.filter(c => c.id === q.call && inUse(c))[0];
    if (!call) return { ok: false, why: 'server', message: 'That call is not on the list any more.' };
    if (typeof q.was === 'string' && q.was !== call.oic) return { ok: false, why: 'moved', message: call.oic + ' is already in charge of this call. The list was out of date, so nothing was changed.' };
    const was = call.oic, clean = call.finished === listSign(call); if (was === named(to)) return { ok: true, oic: was, shared: call.shared, sent: call.sent || '' };
    setOfficer(call, named(to), p.me + (stationOf(q) ? ', at Station ' + stationOf(q) : ', on a tablet')); settle(book, call); mailOfficer(call, p.me); if (was) tellMoved(call, was, p.me);
    if (clean) call.finished = listSign(call); saveCall(book, call); /* anything else that changed still shows as changed */
    return { ok: true, oic: call.oic, shared: call.shared, sent: call.sent };
  });
}
function memberRows() { if (ROWS) return ROWS; const f = DriveApp.getFolderById(UPLOADS).getFilesByName('ATLAS 46 active members'); while (f.hasNext()) { const s = f.next(); if (!s.isTrashed()) return ROWS = (calm('Values', 'get', s.getId(), 'A2:D300').values || []).map((r, n) => Object.assign([0, 1, 2, 3].map(k => String(r[k] == null ? '' : r[k]).trim()), { row: n + 2, sheet: s.getId() })); } return []; }

/* Puts the folder, the papers and the line in the list right for one call. Safe to run again. */
function settle(book, c) {
  const live = Object.keys(c.reports).length + Object.keys(c.stations).length, all = everybody(c), say = [];
  if (!live) { if (c.folder) try { const f = DriveApp.getFolderById(c.folder); if (!f.getFolders().hasNext()) f.setTrashed(true); } catch (err) { console.error(err); } c.folder = ''; say.push('Nothing is filed under this number any more'); }
  else {
    const boss = officerFolder(c.oic), name = callName(c);
    let f = null; if (c.folder) try { f = DriveApp.getFolderById(c.folder); if (f.isTrashed()) f = null; } catch (err) { f = null; }
    if (f && !under(f, boss)) try { f.moveTo(boss); } catch (err) { /* the folder is in another shared drive: file everything again in the right place */ console.error(err); f = null; }
    if (!f) { f = boss.createFolder(name); c.folder = f.getId(); } else if (f.getName() !== name) f.setName(name);
    Object.keys(c.reports).forEach(k => { if (!c.reports[k].filed || c.reports[k].quick) return; const m = mirrorOf(k); if (m && under(m, f)) return; try { const from = DriveApp.getFolderById(c.reports[k].folder), n = notesIn(from, NOTES); if (n.hasNext()) copyPhotos(from, mirror(c, k, n.next())); } catch (err) { console.error(err); say.push('The Field Notes from ' + c.reports[k].tablet + ' could not be copied into this folder'); } });
    const now = kindsOf(c), names = now.map(k => paperName(c, k)); now.forEach((k, n) => paper(f, names[n], paperPdf(c, k, false, names[n], k === '1'))); (c.papers || []).filter(n => names.indexOf(n) < 0).forEach(n => { const gone = f.getFilesByName(n); while (gone.hasNext()) gone.next().setTrashed(true); }); c.papers = names;
    /* Field Notes already lists its own people, so the combined list is only made once a station has filed. */
    if (Object.keys(c.stations).length) paper(f, EVERYBODY, pdfOf(allPage(c, all), EVERYBODY)); else { const gone = f.getFilesByName(EVERYBODY); while (gone.hasNext()) gone.next().setTrashed(true); }
    c.shared = shareWith(boss, c.oic || captain());
    if (!c.oic) say.push('No officer in charge' + (c.sent === 'captain' ? ', sent to the Captain' : '')); else if (c.shared === 'no email') say.push('The officer in charge has no company email on the member list'); else if (c.shared === 'failed') say.push('Could not share the folder with the officer in charge');
    if (runReports() && !under(boss, { getId: runReports })) say.push('The Run Reports folder could not be opened, so this call is in the uploads drive for now');
    if (!c.number) say.push('No run number yet');
    all.filter(p => p.clash).forEach(p => say.push(p.who + ' is listed on ' + p.units.join(' and ')));
    Object.keys(c.reports).forEach(k => { const x = c.reports[k], b = x.by; if (!x.filed) say.push((x.quick ? 'The run report from ' : 'Field Notes from ') + x.tablet + ' not submitted yet'); if (!x.signed) say.push((x.quick ? 'The run report from ' : 'Field Notes from ') + x.tablet + (x.quick ? ' is' : ' are') + ' not signed'); if (x.want) say.push(x.tablet + ' asks to put ' + b + ' in charge. It needs an officer PIN'); else if (b && b !== c.oic && c.past.indexOf(b) < 0) say.push(c.reports[k].tablet + ' names ' + b + ' as officer in charge'); });
  }
  c.say = say.join('. '); saveCall(book, c);
}
function saveCall(book, c) {
  store().setProperty('CALLS_REV', Utilities.getUuid());
  const all = everybody(c), st = s => c.stations[s] ? c.stations[s].people.length + (c.stations[s].people.length === 1 ? ' person' : ' people') + ', by ' + c.stations[s].by : '', row = c.row, keep = Object.assign({}, c); delete keep.row;
  const v = { 'AHCO Call #': c.number, 'Date': c.date, 'CAD #': c.cad, 'Address': c.address, 'Officer in charge': c.oic, 'Station 1': st('1'), 'Station 2': st('2'), 'Field Notes': notesOf(c).join(', '), 'People': String(all.length), 'Needs attention': (c.kept && c.kept.failed ? 'The copy for the record was NOT saved. It is tried again every hour. ' : '') + c.say + (c.finished && c.finished !== listSign(c) ? (c.say ? '. ' : '') + 'Changed after it was sent to the officer' : ''), 'Folder': c.folder ? 'https://drive.google.com/drive/folders/' + c.folder : '', 'Officer history': c.history || '', 'Record': JSON.stringify(keep) };
  const tab = tabOf(book.id), size = (tab.gridProperties || { rowCount: 1e9 }).rowCount; if (row > size) calm('', 'batchUpdate', { requests: [{ appendDimension: { sheetId: tab.sheetId, dimension: 'ROWS', length: 500 } }] }, book.id);
  calm('Values', 'batchUpdate', { valueInputOption: 'RAW', data: CALL_HEADS.map(h => ({ range: tabName(book.id) + A1(book.at[h]) + row, values: [[v[h]]] })) }, book.id);
}
/* Jason, 1 January 2027: a call folder is known by its run number and date, "AHCO1 27-0003, 2027-01-03". Until somebody adds the number it goes by the date and the address. */
const callName = c => clean([c.number ? 'AHCO1 ' + c.number : c.cad ? 'CAD ' + c.cad : 'NO RUN NUMBER', c.date, c.number ? '' : c.address].filter(Boolean).join(', '), 100);
const under = (item, parent) => { const p = item.getParents(); return p.hasNext() && p.next().getId() === parent.getId(); };
/* folderFor() takes the lock itself, so it cannot be used in here. */
const inside = (parent, name) => { const found = parent.getFoldersByName(name); while (found.hasNext()) { const f = found.next(); if (!f.isTrashed()) return f; } return parent.createFolder(name); };
/* Where the call folders live. Jason, 30 December 2026: AHCO1 Division of Fire, Officers, Run Reports. That folder's ID is the Script Property RUN_REPORTS. Every line officer can open it, because the Officers folder is shared with the officers' group. If it cannot be opened, a call is filed in the uploads drive, never lost, and moves over the next time it changes. */
const runReports = () => store().getProperty('RUN_REPORTS') || '';
function callsHome() { const id = runReports(); if (id) try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (err) { console.error(err); } return inside(DriveApp.getFolderById(UPLOADS), OFFICERS); }
const officerFolder = who => inside(callsHome(), clean(who, 60) || NOBODY);
const pdfOf = (html, name) => Utilities.newBlob(html, 'text/html', name.replace('.pdf', '.html')).getAs('application/pdf').setName(name);
function paper(folder, name, pdf) {
  const had = folder.getFilesByName(name);
  while (had.hasNext()) { const f = had.next(); if (!f.isTrashed()) { Drive.Files.update({}, f.getId(), pdf, { supportsAllDrives: true }); return; } }
  folder.createFile(pdf);
}
/* Officers see nothing in Drive until turnOnSharing is run. Then each one can read their own folder only. No email is sent about it. */
function shareWith(folder, who) {
  if (store().getProperty('SHARE_OFFICERS') !== 'yes') return 'off';
  const m = memberRows().filter(r => named(r) === who)[0], mail = m && m[2].toLowerCase(); if (!isMail(mail)) return 'no email';
  if (runReports() && /^y/i.test(m[3]) && under(folder, { getId: runReports })) return 'yes'; /* a line officer already gets in through the officers' group */
  const slot = 'shared ' + folder.getId(), had = JSON.parse(store().getProperty(slot) || '{}'); if (had.mail === mail) return 'yes';
  try { const p = Drive.Permissions.create({ role: 'reader', type: 'user', emailAddress: mail }, folder.getId(), { supportsAllDrives: true, sendNotificationEmail: false }); if (had.id) Drive.Permissions.remove(folder.getId(), had.id, { supportsAllDrives: true }); store().setProperty(slot, JSON.stringify({ mail: mail, id: p.id })); return 'yes'; } catch (err) { console.error(err); return 'failed'; }
}
function turnOnSharing() { store().setProperty('SHARE_OFFICERS', 'yes'); const all = callsHome().getFolders(); let n = 0; const bad = []; while (all.hasNext()) { const f = all.next(), who = f.getName(); if (f.isTrashed() || (who === NOBODY && !captain())) continue; const m = who === NOBODY ? captain() : memberRows().map(r => words(r[0] + ' ' + r[1], 60).trim()).filter(w => clean(w, 60) === who)[0]; if (m && shareWith(f, m) === 'yes') n++; else bad.push(who); } console.log(n + ' officer folders shared.' + (bad.length ? ' NOT shared: ' + bad.join(', ') : '')); }
/* Run once when Home Base goes live: each station's computer prints until a printer address is set on the Admin page, and each officer in charge can open their own call folders. */
function setUpHomeBase() { ['1', '2'].forEach(s => { if (!store().getProperty('PRINTER_' + s)) store().setProperty('PRINTER_' + s, 'station'); }); callSheet(true); turnOnSharing(); console.log('Each station computer prints for its own station.'); }
function turnOffSharing() { const p = store(), all = p.getProperties(); p.setProperty('SHARE_OFFICERS', 'no'); Object.keys(all).filter(k => k.indexOf('shared ') === 0).forEach(k => { try { Drive.Permissions.remove(k.slice(7), JSON.parse(all[k]).id, { supportsAllDrives: true }); p.deleteProperty(k); } catch (err) { console.error(err); } }); console.log('Officers can no longer open their folders.'); }

/* ==== PAGES: what the papers look like. tools/build.mjs copies this part into app/pages.js, so a page printed at a station and the one in Drive are always the same. ==== */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const usDate = d => { const p = String(d).split('-'); return p.length === 3 ? p[1] + '/' + p[2] + '/' + p[0] : d; };
/* The company forms, kept as close as we can to Form 14 and Form 15 in the Division drive. Plain tables only, because the PDF maker understands little else. If a form is revised, change it here too. */
const LOGO_ = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAJYAAACWCAMAAAAL34HQAAAAwFBMVEX//////v/+///+/v78/Pvx49D+zGr9zVfwy3z5xGL2v1Lyv1riv4Hrtl/Rr3zQoGvEj2ONlplWk75MkcFMjLzRdG/NSkvTMDPbKi/SKS7ZJyzWJy3WJyzWJyvUJyyzek2YeE6zX0iWYD9uc3dHc5R4Wj5HWmu6PDuYPyu8LC6dLCZdRzZiMyIzPkkwLCzaJizWJivPJivZIinHICWnISFuHBclHx8hDw0PDxULBggJBAUFAgQEAAEBAAEAAAIAAAC4xPppAAAnoElEQVR42sVcCXuiSNfNO4qKymI6iEsiiCICijuIiv7/f/WdU4Um6SWzfTNT3U9n6UQPt27de+5WT09/a1Wq+KeqdDqTGGs56XQ6SoXfqjz9d4ugqspkmeaXS4F1KS6XPF1OFHy/UvkPQSmT5HwrzlhXsc6n06W45clE+a+AVQjqeLvkp2uRZ2mCTVwkaX6+XQHtdpwp/8VWQhQEdcqv1yx2TUNrqVgtzXC8+Hi95qdbLoD9u6jwdp0UoG6nhas161jNVqvVVPmZariL/Jbnt7RT/Vd3kqKanS95cYpNIGlp5tibc3ljx9TwHdWMAex8W/6bApOiwrsuCEpz5lG0D8Pdbhfu9/so8hytXq8Z8akAtMm/JTC8S3VSnPNb5rbqTYDa70a9Xm/A1ev1bXsXzccGJZZwJ5POv6L6FBXe73yJoVOaE+37vdV2sH4djUavr6P1ej0Etn3kQWKan1/zIp/842eyUqWo8FYQldpsmdF+0xusgUes1WqEv8A26Nn7yGnVa3eB0bxW/xloFWJ6qnbEOy2Muqp5+11v+AA1pLiG/Go0Wq96djQ3ms0WBXYBMEU+1f8TNEC5L7GDnbi44I08Faoz30tJDV6Hr+vBertardb4+zrsDYfD7dYODxCYai6KAsDSWUeplk9Xrfy9U/DxtytVBZ6Gx/6amNAbLwp7kAsQrNeb/mqzsTejlb0J+5stFxCv7P3cUOuamwLY6VbkyawjpcYHrP4997K8LzgWehqhVXWIyh70t+vBJtysu1Z3M7Ysw9l123q3a1l2Lwg3/d2mF0L1CSw5SZd0u6RLYvs7vpzafbwV93WBG4an8TVYhfEhWm1Hdte2rbYVBlYQ6tZ+bO5CRQkDRQlsS7H63SBclaqvOn6SXa7XUw5HDrmBZXTEY/8lFV8Kn3dfxTlLPKMptCoMw669sbq7rlLV9/jYVqwo3IaKvg8UfbdrV8c7fGJ1V5toTvNah7cEtHMhWcbldoLLrPwlWBMoUk5mIJbvOvR+TWM+j0I70JXxrtvddi29qo+7u7HyhG8EVcWyqvp2A6ltxlXLUoJ1L9zPx8Il1Vp05EmWAxzcaaL8hX2E2zuezomp1mpqE6su/LHmQNVDC0IZV5UAsGwr0ivYsSAwqko4ruqhVbUgqPZup1fn1pO169thGEVzzzGkT4cHddw4u+S32dNfgTUpTplRb5IacGl4OeH9dttAqVp7/Tfs0bZnCZShFewhGkDaE1YXEoOeWVCz7TowFMMKoj2hmSBAJBk1Iznn+Z/fxsrTb8viulCb47lcEdY+CiyrrQeQRhVH7wlbNLLs7c7UQ0PHCQyg6aGABilBct1usN2G7aoVdvUAzjLcU2xgGUZTNY6n2+RPwqK9A6zCrzejcLMTqw9nF+h4W6Vtb7tQorCthKudZW16OxzJbre769lB14a5gHys0IDUtv3Bznpq71ahYu2AC+5yB5axP4ybalwUf2oXRTQD8w5pxfXWPOwNyA962zDYWUq4hc5Yu53QICvcwkjQpq+2G2Ag+u0O9qoPeJbe3Qxfh/jx8WZDZbMp5y1erNeL5s1afL3Nqn88SqrcbfDsdk61mrPvwdmtRruuAUtQ7W5HQbW960FKu/6oP6JFBwjgs7qhZVnjbtderQBtvQntHhwRHiXAP0/6jhK27D78k70361p2vnVKo1r5Qyews0zgJ6qdS35x6hrEtR5uAr2NN6eMejBOu95qY68GK3i+Lu0XdB5KH1pdSBJ4ga8bbHrb7WC1wvmgLirdqF0NIsPaDde9aKzWXfD9TidOEsRvv4+rSuKJcO92SyYp3J/WNKL+atS1aCA3fPkwaI83w9F6s4ND3HZhoWBTn/TIskf2Hkah24XSjQO9CynuttthiLMAY7u3Ku3xeNzdwvJ7rbqRnU/5Ed4IZj/t/B6zrjx1cnB0OoiiOMLmeaqKbdwaYyCCgo9x6q0x1G1F1V7bgx1swKbbFTZ1O4AiBf2d/jTe7XWlH1rtYLNeY38hSdiLsTIOuYPzVlNLIazTCcSb/CLvfC0v7GCKH1t4flLk/L3TCXTd2eOEQcl14IKFwKHfbfoU02o4xLfhgbr79lO7iyOJb9JgQZv0qviVPc4ETgGgVWA/wtWW6t7UFrecoC6J5y3OeZF+vY/YQvy8r8K5ulnB34RFVVvjKFzjjFchphG0edO1DJsnbCtg4ejDprar3c2Krlr804NXhCq2lSCAUAdgP10dVgSEZw9UaixQXRkN1GseDP7kKz8EzrC8FElD+Bojkb+bgoiO93jkcbVtg6kPAsPCBu5oMge2LY6+FfaDNr7sSkRwiNxzcJwnB3IekryCkK3ftvYHVLcEgYimNdXF9bKsfiEu7uGlcHH65k7rLukb1L4JJrqGCdi+jlY7Xd/v8B42Nyyw9tiyrtHtb4Lu+hXa3V2vu21ovNLdW3YAlQvWAhYEBr2KoFcPVHhdcz7X6m5x+XIX6Z7PJ7PuROF+rH7E1RrvQ3tD84gDDyMB7sldDE0dyobdGY6G2/XwDVqEd98BHcQ5tkIwCWszkGwf4UeP2t4uUS3kq0ZOzQRR+QoWVEu4Z5w9ez9u1Utc11TDPkb2AGENYemhPVzbMGI69N8GC+2PVmu86xr/gN0PVjCltK8WLFp1LIWFJc9g4wMqL+r39g6Mxan4ykZQ42HZ62NsWQ/W5dM+OlF/8IYXp+rvtrCekAjYxApI1vQodrkoyRW0fAQftOm2wzuqkZDVhx1U55ENAY7rWkqD/2tYld9mxTVpqTDsQ4GrpS0ufJULtdM59AejERxJFdYSHnoABzccIfSyA3DjKDqIBY4YCGzrIVUcqlZuYZ/PqT6es656QLXqhfNWK7l+5bXxH3TPtdZ8txqMhH62pN2DZSEuyHz7Ck6gtBFUjAbD9dC2Q8DJsixN00Ss9IgvDlEkkMGDC1jCD85VyEq82i01mi0EKRDrYDdv4SgWy8ovccE+JJfCr2mRUFO8EvU+LW2MWW+aCMK2o8EuDMLdavXWI6bsiGBmOn15vq+X6RRRUnY4wFUjDVDG29TVppZcS10lqh4zBIN+pNX94pIoX8DCQYR9MKPeaiR1FK+lp8KuFsRlQApQmwHejXHzISMkYvn27Y7q2zd+/jJdphBaaPfXK+zgwI7G9Xq7tIQZwm3soIjH4bdx8s/n469hiYOYmzyIAtZo3cc5qZuZeMZz7oDLz/l/iKLtIMqOSwpJ4niezpbLGUDyOy/iW0R2mNuQ2MqOHHgciQrP16zjXEude+NRNPOvjmL1aXI/iOXhecUvteq0K8R1ciWu9boPUOlyKjFJBPlNrPNxOeO3X174/VmSQWIIMYDKkNpwzoHKgbW5n8+dPIqTX8GS9D1WSUjL0/M64MPUHTpH/C18VaiqHaXH5YvE9EJQZCiZUPickfPs5ZmwiHiaZgsvgr83Spmf+HoRNreEJXQ+/kLn6XrOhVfXYKBe78Zm1cfe192LwJXfiGs8P2SQlNiqFwAgqNQ3RVJXM11kxM9JKUiKbJZmbg2aID3/2VXr5iEcrO+5pzebOo9d+pVyQbVAZBxq/Pr1gWvQP5h11b0ImpNfF+2GkaX37fv2/DI7nm+ppzVqLUaTTbXRMBeXWy5wv8gfWR5dJy8Ev7q4NZxnuze6PzXOs9D5U/4r5RI2PtOo8W8PWK9gNBEifL/EdVu62fLl8Y7T9HLL/Hat+WGpqpvebtxlbCXX8/R4OQtUlLZxCFf0FiWsEdWExP5X0VmlihhpgbMb3h9G4kLeBZ7Cv5W4jtOHPZgtkcSJjYYq8bQewDQ/w8ZK2yHW8ix+N4YdnIfD9YeXf4WdrzdpUH8eaojo/grVmr+rlpS0Hc61u9u4JERTZpbO1yJx8E7wmC3+w6VpTA40DAI7JmUSavo8g3YWcM+MWLafXn6wgXJ519MvLBdo/IVWy9z3Pj0N5QXHUafZAaqX5+R2X/kCCtxsNTRVNXxDykxzfKRQmgjnkWe4/yAkPDudF1q9BT+xWn336lAuE8fpp8rFvFFxTlq0WqPXH3B5UIr0fKasirzM4bg495CTGWe+0XBMCavmUoGaApjjx4sFfjAtxO+58LZ3M/q+F4JEtJLisvxZ7hIKj1w793A3eH39Ga66USzpVW5Jo4E0zj2V02z78enkOw6/qqsN/1wCBETEBFgNt6BCznITxn313TMjywodqXtQkZ+Iq0KFJwWEefgB1SvphNOIU1hHRGmZ/vHgQT46ShaZ39AM1fEai7Px6b81reEX+THhPi66CBy/g7XGLkoqGFd/EBf9Ic4vcg774etPcK3CeXx8fkb56cSgtvURluPUoEkL1cxMNzXypFGvPf6/BdVzUbE6FdDKZRb0t99ryOB1AM4Fi5r/6BchrORMo2VEvcHoJ7i29uI8fZ6ec9eIEXHrH3DVDA8JtRr1HvrkelBgX3v/b8gKRsQ/cx+TQ3f0g25BXHuDpuuSfC8uJNlupWb1tqufSGsQZjM4klum1cDGEaWpj/dtmQ6MgqGZBv7oWg2eZgESdAft3wq/0TDOOe1+evhe5aW7nsMGX/PvTSpsVp4XCS283Ze/OPoks3VwgLrjNGVgcO3kckmNd8tea5uub/q6p086vuu6Bg5D611Wt7jRUs1TPqXnzoPe56cevQli56gaA/lPtksklXPYLG2+CQ+CoI0GPdK0Mpba9g5H8aqXjDYJkUfxkFdN81y/o3eU8g+q/PDb8j9bDf9GVEjkn46U1vPyYH+CheiEtJ/aZVIyH7exwhgf5obsLDws6KrBjO0BtHHNAy228PnlG3VLHDOwX7J7WgTNdTsEM5mJNUE1QO+4rtlSiSoWsmreYYFTHD8SAcgp3JOI03apUusrn5PKKfUdyaCDPw8Hr6PoAOrcD+mIYB4O6bNgT+fMkE4vuZ4zs9ZSHZcwQOan0i3jk9kE35mgfKE24ss1Fh6zLjcR4ppl4Z0BIvvViw7zAxJoMEAG2eBH8iz0/ezUyP+2QACePQi95GD3sKM9/DaENX0W3Im6xc2hKwKuBlEB1ItgC6BXItJAjNHRdbjwmDuoNWsNjbyY0oLEqfUjyU1YFYq9eYQMBwwQSCsM+uy+izBZ8EhxDQFqD57AjwFosPfzAw5IjNdYEargfM+w8GpJFKCh5wwbqM8EF+WSbJUQp7OZoncSRnc0IMmiBnJKNcCaZYGMFPC6KCC3tZY2jnpb8hvGa+e78RJFFNh3IwrfYHEXaZFt1vP4dtjsvRQiH60CaJbgVynRt1rlPt5yKBXYQQnoWwlL/J3OOvrkHDd4FnPfdxqLWyJhPd+NBD1aLBxVjU6JkZmR5cVSpngrwhki1e0xeBiEiEbTMJz7HcOa+0UKifekZmEPkYWr3XlVTUfxcjITu3cPEV/ew0XgUnz8tLpIYzfx4RfzqaS00C5GoeBxcz8WZqbeWICxhp6w9Wep9XCGtxMCypLQrPrB3IvmfuJZOopHeLK1nS0lM09YP3hwPdPVJ1MBZXZMj8cUkQWIaCI5Fl1gp+Maqmq2fZTVVITBSynVKQ4jEjxQXHfh64ZhaIYJBesNmX9GNBGLKi8YPIQl9F1oItQLP+QXB4osxXHuRZl4TlA5nosHKl/pzJ4lJ57oOkxEQoBsSuIC318qHVdt1fzMqIFuIEwR2gXCdrC3MFiR5/m+7819f7HwkOBgOqLm3aR2VZB/P+F8OXcmtMKhGC/idB5EXpYxB3uQWjE98lzh4DcpshbO4FJS9WUilLRDgtG5Wx0lnU4nwFVvmYg/DM9spLfy4Mwy0pt1hGjFMEzThLw0Peo/WL1IkyAKQ3CoeoL4SxMXjf1Yb+suTiP38CD28HlZ4LHNuO1pJlyzM+lwC/FnSqKEAkMnmR47ZbWXX6bcRtOAMXHiLI0bzuksD+M0wy6+DvZz1xGgDMfxEHesBKmTsdkTCQ2qAsa78WWg658WY2vsxgeUCkKxh3j3q1er+a7pt8nJHV1u4cvLcYKqeBV9XMjaKFX2mMHs42P68jJTXGbQszhpQ/3jm7T034TpgnmYA4/jgXOYTEkwJ2DQ7hadew1FZNoeHqE/n5xoHuIMzLsXpQygQeHTdrOV5Jnv+iAMPqyotGWpQlhPs2t+BCz4sWNeAJaOX5t2dFera3HDhUxUlAjk2VnSREDnx07ba3gNR/NEfuHtnoObQdwJC2Gtj1QZ2+bGY6jWMQtoHoRqzc4IiKno6fliqho0ayoyIFPGnR3CShIJK09TuBAoB3Z4BiOBBKcDNlYDxymkuGBRkT+DRXAMr+2pruaIAEIE/nX/Ct4lAnzklvcf6U/oz1y97fpC2FQtAEhuC/pctdYwPRhmn5rFWP8I86fPUFWbzUpY6fLI8zhJ6SInuqvCO9ZUDYxWz27itaYw0igDhmNX83AYPMBilnj9RpPqFozNEODL3NEjkkb47WfefOy5cUQnSvIAoVwYQ5AX1OChTSksWgT41mX89AFWMjulOZIgS9qOTgdMFRS/nSRGE8f/KHYeOo9CceS5BvmZrztj1FBtJmxFVglnqHP5lDsSmf3Iv8Ve5CXC80DjpTekk8Yh1FBzroFhUeFBKSY4NNfZ0ydpXY9YiTgPPIz12sL0ZxOv1tSygm7sJV2gpWRx8BzfcHAcPdc9+EiGD0vlunRQkUYSt+492IbY4bjj+gv3yhzuQMJKYHHJgIskLRy15eodGniarGo1OUlYaQlL5FCP5BwvpXL5fqIvIG1wiqU4Pod57LjgtAClOfyIT+Yw6IiTmeCdPCUXeBRq/KiMQ2DVvNQz/XhC+gBFI6yXI4JPlpDMxHdRaabGk0SfodvwEu+wYLEUWovqZPkspaUDjgFMMHYk9glhLTNLdx1or8luHWyja7hu29qDs7RQlr0kgHVj6XdTSmv1+jaI/PNhPp/EpKkjuh5a+IspYcUmNL/lKsIdHmGQFfjDT7DkqkizNlMmLnMSiGRlyJ2SlC0zlG8kLFhox4ld3XE9JBo3cw3mTcC6gj080iFI9O/m/nEeRm4OYsQ8TwmLGq+lxenCmplPadFkVdnEcRMqnxwFLNm6VK0oM/LC6aSNX2y5nsPMhICFvU8WwcH0uCAlR/cRDcArggr3QQZ9CYukhhVWqVvYNW8BzzP3hdF7l5Y4iAZaK1xNldKa0qlWSeI7MKidZZYd0QiizyaTGSwsYJFcdFwHFcl0kaZITTykdejiJB5g3n3TMaH3aNpB0mSNdPhHWNoDFk2tmy2ghhP/QBP3DqsuUmrsHRF+evqSwGaVDU/8qOD4SSt/KriZJSzdqcNlIUmI5BYsBN01458Nkvtj2HckeLw2zKkd9lHL+gSr1ow2d1jrYeRfDuhwSuJ5/+31rvLpjSrfAkFhDFhzlc50ekxZza1UhEsErDyVVv5IKy9hQeUnJnPoTjuFjkFv6DJwEmGjaOU1OJ+aK8wpC+7Cnt5hsZyyeYQjSDYkXgDVSpkWFHbrmQYCP9Vq4SzHKbbTmSizZ1jzRBFL4OocJax0dvwIywQvho1vMq5sJNLMA9aK2gIrr4016XwolwFUXr2r/EcDwYgtMdttx00zD8wfHWzCyiPm0VWmBI9pwvI14h3QP5w9scAhnibpHdbyAet5OhFWXmMKgNTxdBHm7BjdYY3xh84nJFO4Z8Mvy9Kcju+wqFp5Gow9qJY3x9YKykznw11UDaMtkpCGOIp4/zyHRp3FSbwdpTk9Hx+wvpFCsIaYLZgjRIydPgjXOyxXwJLeGBm49HqZ0PkcRWFTZh6Gm7l/O/Qhshz9PvDrJQsECSSveVBmeRRB2mfpKRG7qHQErOpjV6dStXgQfd2NEw3MphCvBVeNLfsAy5Ow3mTRk86HATU+L7Nag97OQ/JxPPeuh2A/j/prEVEzzj/e/AaTaCK3pZozpUwkp0fwkPtJ1N/ZKZRP8C3U6Oga9HZL8EARFGRwHxQNVB5/3Psmii4XkFgIW5EWAgH+aiDii3Hq6rC5OMMjeilhIYhreUMsyZNjkOBoIuyhvQSskr1nwszfuTwDSDhqjwfY9BeZ10DtaCbpN70auGgMx69qNXj/xd4eMfFRWlNFsNOkqfIoDJi+j+Chg9DzwZcRa8D9iOD1RUYYNTXWzdhfNETgs+SjA1ZaBjuwDNn9c4a1pDUue2Khjsh/4RimItJ9Scnl7YOHaEGYeuSeHNYwuYdI7hbxb4LLn8jlReBDzwOrBZGdogHSO1B6oVwMJUQ85iwSlC00iguH8UXAOoJd5edzvgSzyXJxCPIzRTlB6qam1XyYFBUs5XISx/CbUC0YIhcv1m5raqOmocUe20gu75yYCpeRj4/KMRgXC3XewtQtzz0jFEGEKHeRxwevl96Stp4myP21ZJw4EYb2WK4lE773JYwKhAVmasZejqqCVlJTOmoyk9284d4WLmUFj9l29qIfoR7LyIdFRJmBwM+CmLrHhQX/6TMngoAyGq5FckvG+le3od3z3g1X0ojpfdFMzcqFHaRiTRjte6YRT7K2X8Y9L0hCMKXXjxwTYRrOEOJIzYw2wx6EhYyziBPpNJiCYKGdZNrlHnoxt3/1OoyQS70HiuTzMBKPxHY71hmUCcT8+/KeguBXU6JiX0yrhpyq35bGQZoHGMnRdoMmxgidgs54jFxSSIOhMvWGTKWYHloWd3HRPFwi5OCzPBTOIKSNkN6a6p0XziNlWtOPiY7cyMuz3GKhzAKbqDLOJsgkmfKnoVe6ew8SeQ5Flfq1Z/c37BTco/EQEYYthYWUzYeMDfqO9vZqdzhm0WYOkfWlj4qizas09CJ7wBpXicpESSdmzmYqUzWPRBITOMzXTNAwZpQZZ/XuDcvMiGQFsq9DjCa8iT4C1WcPnMwHynyu0YLtWtmH2yHYHJKCpAZUdRiGQ6i+TLvRdqXaPTOSXS9ILjODey/ul6k3qNsM2QffNLMHLhj4i4z0hcIPHhH8fa3QvKAJzYrLFkZZsVuwfQw9jkg09w63vHyit6HInYZCXFDpQuZOkeGDi/AbyKb7nTaBTUu9eiEmpAInqFM1gAtJdfkUpzK9BX/4s9Q8Qn8TnByR+SN5KnKnLNfCSIz60KU96vEfiyDQLuk1mGlW5Q4WF9pvtWF4LhPNM5FpnuIPUrzg7y5T4Cqq+Ykmf0FmmkUG/EdUr6JFpYbU3IeKQQVhwpk5ZG4jxgNe+2E42n4qgMjMm4TVQvSaXU54DHyCAhjDPF0k5EVSBMlJBDKqSBpCqMSlUVoyL0/y8BNhrew5t/AMm1X5kAGn1i9a6AQQRYL1YPB9zS/KRWyNTDNcCfKzRNVsOAu3UWOhx/UnE2bCOwySkdACgTWMlpRXqteYAD9NPiZOfxAWErqo714+NS9WqjNuo6rOJcEZjX4o3B2yl1K38FQFUKG9yEj82GUCvsbhMQQfiBcM9BqBW2vI9IkQjPsIYwdYJLmokQ1/hIVeF8SL6B64fa7diRaIMxnCPBy8vv60oIhtJCyk8FIpK2QUHceIfb9tamzqRvjRqiEaRfoEAc0izkQWuaGnaCGrGYRFfUdX3E/qXAeQapYsvqtXg1QSa0119j/Zep6U/hypz+n55KObIJNGtcVYI4kRgKMXHhQFpR10ViG5Zyx8H0QDvU1M8SBTnrjxBbo1PSJruhr+uIVlTv70k4JiuY3ftRt8PCrgXQk6ZdED9DD1Lc9ctKFgiKocJAohPveALIzvxoZnlCauBVN6u7KgnB6CNzmi9Llux0KU+9O+/vI0slfYXv1kD+HdGy4eGF1G56SBrarjDEJecLLOwqiB0uKDmQHhAhEhxCUMSYs/1+TBT9GtkTBMB6zB94XwSFQ5P53CT52wNx/Pv+/9cHxXI7ZoNBJRCb+lrom8gWPqooMF2u0gyd12yRAT1KrNxoLJJmxfG+cAP2fG15QtGonByPn1+8241wl+3iuFUOXBcH6AxYYW1S/OQkEwXHPFtpwgG7SxoOVHQ+mg5sQmTKtXc5D0h81Smc/M+HOYeUFWC4dQV9HI8mPJGcKCb0KbTKX60xYbwXAYM36nXaTdaLpiW5JQ3FSGYeiJKlK3dC7gVRCRsJzCmWMnT1TD/Ei6ikO8vOSoHZg/PnNvJwvov2g9lf0ZP7T+lMZObZq5aGahWS153wyzW7fUubfYNO+VYNpSPwfLXN4ZImouZ7ZuqS3neyP/JosEp/eK3Y9NNugc85paNPr+/Hp1egbZ6nRZvrcCTjGFdUbhsPm5MULzstsFvPnRToXMCrOptMXedxZoINO4Dz7z80bKa9z6tIsr2WFTNlSKru1EeLeXsgFQdEpptUeJChbVgRl574YD81hCyJ9bKD+Y0p2Yy2DSu/JVb2Cr9qnLRvZJtZKLbMBCRb8R5/f3ZLV1JprdDPa3sOIk5thODMde7qJKF0bZLndL0OUpjuMH1fqd3kAk8jrnMhu+/oCKXVKxlBU7kVUHhpXtf3dgogsvS5jKdlH4uIkePNGAJ0AhG4fynXsSbY8oZn3GNXo0NVeqX85nOWyVenv0unHra36JCi+KnmuMX6EUOrtrDt/6WLx3TyWy9PlNVIeX6PGcRxrIiWzHvLLfLeqzWeTeVITg83w6ftkOC0vPULb/2HmahpZ3eW+k9Pb2K8ZWgsNDYrI4vUxFVmlZUntBVtHfCS666Ys2vrJp8YLwBt2+JSomkBGyXs7pl7DQPMxWymEpLfR3sl/x3t4J4ocGrK04B5TYox9WlIUZ74hm2JeyKoxu2ChAQnTd26BzTL03U7rIDkbDO50fApZ7+bp5GJbrKjKpop1JtEepotqB031Gm6ZohkUHwitSikPZ0czG3G8yWCxDRNnWnGbZIUCLLsZIXokLqVfZ7stuX+hnbyiPlUhLXosvph5kB/gDFndQoDrnonUYFCUSRno77CPRKcaBgQzpEGzd7BFcz9hoLTut2QO+Ir+CcA/AZbCdnH269SaiPzzdSJot/5cNi+9tuoRlE9Za9EfLl2KjNUQfis4KDmYFuxVmlzF2GwThnp3pbE4vPwBSiJZ5DBtgvAxj6XgxPOIBjyisXy7mCzl1Aj7xuilh/fbHYI1GQNWSPb9sS1dFW7pQCM7WYG4NlYUeJx0GnCzAfJFc/XLCYI1XWO+2PQy5CNGv2HUk262FuWdxnLD6fwaWyIoh2SRlxaEavExJEDGOUVXQjoAe6t0GjfivAhsn9odidB8bN+J4WW8YYvp0J2GV8pLeQpj7Jnsy1n8KVh8VW4z4lspwzQSqYNOXr49pLGvvcUISQyscrkMyfzjEAAQGW6DI1CgUA2wMm1UVHfNHm8Hqzo3v8mK4Db1H19MfhQUDceBwhdl8R0XTHg7e3mSPIUeUOUe6x6wpJ3uQUtlgtnKLme/NZj1CnmPDcTZMsrWRBLVKcbHzIxIjBrATOfrSWlCLCN3kyMsVf0RazfkhYrufmd13EHwkGLzdnZhZwYgyJg4JL8ToX7jqCnicrRvbnEIdczAPs2xWYCIrZEnXjyNgi3GY5H6Imphl5wQl+vS+gMVWDXTEggw4Gst8+VWqJ8Vt31nl2sYo9XjP6dcx4G04HAzhcErX0gMMRHUxFChmtgAcuhVwLvc+6yP7asWYDl6cLb4aGvxbKJfPfmf8CF6rJi4MiQtJsExytw+css/JcwtnMYKgtiuKLBCjbXNdCfaYwq2254rSH2w44mz1twDWfW82lfKS9usibt+ocbat+HrOpwqFLBYuBp9zOUDIoqs4yh+ozg7S0buchOcwN4Y0rTEGvPHhqcop4qoyVziMOhbTbRzS+9R1F1FeckznliNgchenY5F8OQmIZMQRA5NXjInnJxJKVM/gWPuf44LVWk4cVtuYn+QQImbt+jwGFjS8yznANqbxxLAZBrbgDL7rQx4/RiByTNzjdpk/MDeJGVNcGnDGBTlL0TBIevR9H/KoB2BUcAwGYq/amGGg6Lr7wOT5xK4qHJxq2ysbklr/wMHHpaPFbQzooweV7fze9CtvzcFkU4rrhBD+o3EDJLf/ffgvZupgskLMgA1CjHEONtg6zNuGUVsPlSdcemDgUEYYlrXfftof3ZQNZJ0kPR2TPzKTy5YuRVzYIKdrTJlb+tQdjd1SODoJFwlrauMGlD4GuAILE3hWQMRQdPghDJph+nX9AyySOJGP7NzfqvKHr8yoVst5MpAvke96W5eGa4UZdAzdYTyXE244eiHqIjs4w92On8OwwsTv+hjTNYJg/OEUgjCsyeF69nzOcTKMe/9wScfXo/EfhuODfh8DkxyN79EDc+bOwLx7j54xaj9hVr+N+xe6mE3uyn8tCgmqD7sVYk79UZt/IyJMx2M8/uBxOJ6pkEr1T92+cJ9FgkMtFxPoIZC9wSdWMKi/6UpLsMeU99bGBDPwwZxZgf4krmUIeTkELxsQG0dIfXEr0HzMG4uaXw2rfIlLNOfh+oZyoddAVBt6UHj6E1hxJeJNB93+cCW8d9AN+MGq4AqNansD+gPzFnax+RLSx5sXtBieUfnzFyjhSHLaSKvV7wuftVAAxRBsqGMYnu5mTIGMyZ8hQMy67tr/440LvAjCs+kuI5gReETeUzE2tftdF+icxBjfbVn9S1fYIDgsstgXDY+IAh20+YlLkaIgFOoDZlNp7zH+/Yrp7ie9bew2kBYH9LGZZkhxjnE6cQsE+scIqYbWetzqkWanK1LI6V+6bIRxEG+tQRroeitvQPExfycuRtoE47G9sw1cXNAboAeS6gZitcWs+RYGfx4oFcwQ8w6UIIr4PAi3TTdGzo43rcFcF7dE+YtXszwp8YXXCpQL9vh6SuD2VcPbb962uBQAsrC3ow1CY4rJHogLFuh6wm67zUF9VMHG3DsDkPLrTV79VhSndNmpPv3li2yeOohjyplWzvhhvP7GNghBLHG+4Bv7bK7adnUFAAe4v0anPcXnGwzR9za496clJoEkJMbcS9xhoyhPT0+Vv3MZUaVsfII57izhL/PrOdZ4bQzmc9erwUCMIKztPmIdtHTb4QZz/LvtGpXvAdIX3HRzgVwJrkm6wKOh87PyuJvqb9y2Vfnfxy8VeaFbytF5J9r14C3vrb0rluHW6JNhKDQEy7BBrXhFF++UAi4BqTTW/x8XSz2ulBIPiCYMeSdYnSG23XtP0MrJfH6NOty6148Yo9QcMqsbmp6r9wuq/qkbDGcFBYbAEaw1ElHqj+lyjFh4HNQgxQUo5Z+D9A6MAsMdXG0cMA4swB+tRZVoxH8RjcGk404wGAVXiIr3B1b+8evdAExZirvREL23DOGPGLZiXnQgarwsjZtQdWNBo3nsVP6lu/DQUjPB7Xu4NdCgEYM/ghMP+1gb4YzHBMWBTuR/eW/Uv3WjITUs4ZHEYCIvmTLRMsDbinihoWOKa628VN6z+K/e/8i7AzuQBu4u8ykaOPGWzMjzcw31C1je22mi/NvXeIojiYjqVJwSH736bBrEYrnThz+AO7jw5sfKf3LbKXzmGfeZwYkvYtKMeIEbWaHoKCIk//I9mZ9cU2eGEeoLJimvMs18lZ7vOOMNhtWn/2ZVhNmPU9CCy1mwDN5ai/uVlKf/8Nba+yVVnLcriUY8kVcD/l3z+X9Uihkucf4ZaAAAAABJRU5ErkJggg==';
const SERIF_ = "font-family:'Liberation Serif','Times New Roman',Times,serif;", EDGE = 'border:1px solid #000;padding:3px 5px;vertical-align:top;', FULLW = 'width:100%;border-collapse:collapse;';
const cell = (label, value, more) => "<td style=\"" + EDGE + (more || "") + "\"><div style=\"font-size:6.5pt;font-weight:bold\">" + esc(label).toUpperCase() + "</div><div style=\"font-size:10.5pt;min-height:15pt\">" + (value ? esc(value) : "&nbsp;") + "</div></td>";
const boxes = rows => rows.map((r, n) => '<table style="' + FULLW + (n ? 'margin-top:-1px;' : '') + '"><tr>' + r.map(x => cell(x[0], x[1], 'width:' + x[2] + '%;')).join('') + '</tr></table>').join('');
const band = t => '<div style="font-size:10.5pt;font-weight:bold;border-bottom:1px solid #000;padding-bottom:2px;margin:15px 0 5px">' + esc(t) + '</div>';
const heads = l => '<tr>' + l.map(h => '<th style="' + EDGE + 'font-size:8.5pt;text-align:center;width:' + h[1] + '%">' + esc(h[0]) + '</th>').join('') + '</tr>';
const mark = on => '<span style="font-family:\'DejaVu Sans\',\'Segoe UI Symbol\',\'Arial Unicode MS\',sans-serif">' + (on ? '&#9746;' : '&#9744;') + '</span>';
/* o: title, under, right (lines for the top corner), foot */
const formOf = (o, body) => '<html><head><meta charset="utf-8"><style>@page{size:letter;margin:.5in .6in}tr{page-break-inside:avoid}</style></head><body style="' + SERIF_ + 'font-size:10.5pt;color:#000;background:#fff;margin:0"><table style="' + FULLW + 'border-bottom:1.5px solid #000"><tr><td style="width:18%;padding:0 0 8px 12px"><img src="' + LOGO_ + '" width="72" height="72" alt=""></td><td style="width:64%;text-align:center;padding-bottom:8px"><div style="font-size:12pt;font-weight:bold">TOWNSHIP OF CLINTON DIVISION OF FIRE</div><div style="font-style:italic">Annandale Hose Company No. 1</div><div style="font-size:16pt;font-weight:bold;margin-top:2px">' + esc(o.title) + '</div>' + (o.under ? '<div style="font-style:italic">' + esc(o.under) + '</div>' : '') + (o.fixed ? '<div style="font-weight:bold;border:1.5px solid #000;padding:1px 6px;margin:3px 10px 0">CORRECTED. REPLACES THE EARLIER COPY.</div>' : '') + '</td><td style="width:18%;text-align:right;font-size:8.5pt;padding:0 4px 8px 0">' + (o.right || []).map((x, n) => '<div' + (n ? '' : ' style="font-weight:bold;font-size:9.5pt"') + '>' + esc(x) + '</div>').join('') + '</td></tr></table>' + body + '<div style="border-top:1px solid #000;margin-top:18px;padding-top:4px;font-size:7.5pt">' + esc(o.foot || 'Made with ATLAS 46. The official report is the one filed in the RMS.') + '</div></body></html>';
const sheetOf = (title, under, body) => formOf({ title: title, under: under }, body);
const notesOf = c => Object.keys(c.reports).map(k => c.reports[k].tablet + (c.reports[k].quick ? ', run report only' : '') + (c.reports[k].signed ? ' (signed by ' + c.reports[k].signed + ')' : ' (NOT SIGNED)'));
const split = who => { const m = /^(\S*\d\S*)\s+(.+)$/.exec(who); return m ? [m[1], m[2]] : ['', who]; };
const byLineNo = l => l.slice().sort((a, b) => a.who.localeCompare(b.who, 'en', { numeric: true }));
const lead = top => top && (top.chief || top.deputy) ? '<table style="' + FULLW + 'margin-top:10px"><tr><td>' + (top.chief ? esc(top.chief) + ', Fire Chief' : '') + '</td><td style="text-align:right">' + (top.deputy ? esc(top.deputy) + ', Deputy Fire Chief' : '') + '</td></tr></table>' : '';
/* Station 2 is Form 15, line for line, with two small additions: the run number box and the apparatus after the name. Station 1 uses the same page. "top" holds the two chiefs' names, which come from the member list. */
function stationPage(c, s, x, fixed, top) {
  const two = s === '2', one = s === '1' || two, all = byLineNo(x.people), main = all.filter(p => !(two && p.guest)), guests = two ? all.filter(p => p.guest) : [], half = Math.max(15, Math.ceil(main.length / 2)), stayed = p => /^Station/.test(p.unit), tight = half > 18 ? ';padding-top:1px;padding-bottom:1px;font-size:9.5pt' : '';
  const who = (p, w) => { const n = p ? split(p.who) : ['', '']; return '<td style="' + EDGE + 'width:' + w[0] + '%;height:' + (half > 18 ? 11 : 15) + 'pt' + tight + '">' + (p ? esc(n[0]) : '&nbsp;') + '</td><td style="' + EDGE + 'width:' + w[1] + '%' + tight + '">' + (p ? esc(n[1]) + (stayed(p) || !p.unit ? '' : ' <span style="font-size:8pt">(' + esc(p.unit) + ')</span>') : '&nbsp;') + '</td><td style="' + EDGE + 'width:' + w[2] + '%;text-align:center;white-space:nowrap;font-size:9.5pt' + tight + '">' + mark(p && p.unit && !stayed(p)) + ' App.&nbsp;&nbsp;' + mark(p && stayed(p)) + ' Stat.</td>'; };
  const rows = []; for (let n = 0; n < half; n++) rows.push('<tr>' + who(main[n], [8.5, 25.5, 16]) + who(main[n + half], [8.5, 25.5, 16]) + '</tr>');
  const extra = []; for (let n = 0; n < Math.max(2, guests.length); n++) extra.push('<tr>' + who(guests[n], [15, 58, 27]) + '</tr>');
  return formOf({ title: 'INCIDENT ATTENDANCE', under: one ? 'Fire Station No. ' + s : 'Filed from the field, tablet ' + s, fixed: fixed, right: two ? ['FORM 15', 'Rev. 12/2026'] : [one ? 'STATION 1' : 'FIELD', 'With Form 14'], foot: (two ? 'Form 15  |  Incident Attendance  |  Rev. 12/2026' : (one ? 'Station 1' : 'Tablet ' + s) + '  |  Incident Attendance') + '  |  Filled in with ATLAS 46' },
    lead(top) + '<div style="margin-top:10px">' + boxes([[['Date', usDate(c.date), 42], ['Line number of member completing form', x.by, 58]], [['Incident description', c.address || (c.cad ? 'CAD ' + c.cad : ''), 70], ['Run number', c.number, 30]]]) + '</div>' +
    band(one ? 'MEMBERS RESPONDING FROM STATION ' + s : 'MEMBERS RESPONDING') + '<table style="' + FULLW + '">' + heads([['Line no.', 8.5], ['Name', 25.5], ['Attended', 16], ['Line no.', 8.5], ['Name', 25.5], ['Attended', 16]]) + rows.join('') + '</table>' +
    (two ? band('STATION 1 MEMBER RIDING FROM STATION 2') + '<table style="' + FULLW + '">' + heads([['Line no.', 15], ['Name', 58], ['Attended', 27]]) + extra.join('') + '</table>' : '') + '<div style="margin-top:8px;font-weight:bold">Total: ' + x.people.length + '</div>');
}
/* Form 14, the first two pages. The unit names are the ones the company uses now. "all" is everybody known to be on the call. */
const UNITS_14 = ['B46', 'C46', 'CAR461', 'CAR462', 'CAR463', 'DC46', 'E461', 'E462', 'GAT46', 'PT46', 'S46', 'TL46', 'TRL463', 'U46', 'Station 1', 'Station 2'];
function callPage(c, r, all, by, fixed) {
  const u = r.units || {}, at = {}; byLineNo(all).forEach(p => { const k = (p.units || [p.unit])[0]; if (k) (at[k === 'Station 46' ? 'Station 1' : k] = at[k === 'Station 46' ? 'Station 1' : k] || []).push(p.who); });
  const td = (t, more) => '<td style="' + EDGE + (more || '') + '">' + (t ? esc(t) : '&nbsp;') + '</td>', name = w => w ? split(w).filter(Boolean).join(' ') : '', car = (n, v) => { v = v || {}; return '<tr>' + td(n, 'width:14%;height:20pt') + td(v.make, 'width:25%') + td(v.plate, 'width:24%') + td(v.info, 'width:37%') + '</tr>'; };
  const units = UNITS_14.map(k => { const l = at[k] || [], x = u[k] || {}, crew = l.filter(w => w !== x.driver && w !== x.officer).map(w => split(w)[0] || w); const low = 'padding-top:1px;padding-bottom:1px;'; return '<tr>' + td(k, low + 'width:12%') + '<td style="' + EDGE + low + 'width:7%;text-align:center">' + mark(l.length || x.resp) + '</td>' + td(l.indexOf(x.driver) >= 0 ? name(x.driver) : '', 'width:21%') + td(l.indexOf(x.officer) >= 0 ? name(x.officer) : '', 'width:21%') + td(crew.join(', '), low + 'width:39%') + '</tr>'; }).join('');
  return formOf({ title: 'OFFICER INCIDENT REPORT', fixed: fixed, right: ['FORM 14', 'Rev. 11/2026', 'Officer use'], foot: 'Form 14  |  Officer Incident Report  |  Rev. 11/2026  |  Filled in with ATLAS 46. The official report is the one filed in the RMS.' },
    '<div style="margin-top:12px">' + boxes([[['FDID', '10460', 20], ['Incident number', c.number, 30], ['Exposure number', r.exposure, 20], ['Date', usDate(c.date), 30]], [['Alarm time', r.alarm, 20], ['Dispatched', r.dispatched, 20], ['Arrived', r.arrived, 20], ['Cleared scene', r.cleared, 20], ['In service', r.service, 20]], [['Situation / incident type and code', r.type, 50], ['Actions taken and codes', r.actions, 50]], [['Property use and code', r.use, 29], ['Incident address', c.address, 50], ['ZIP code', r.zip, 21]], [['Owner / occupant last name', r.last, 37], ['First name', r.first, 29], ['M.I.', r.mi, 9], ['Telephone', r.phone, 25]]]) + '</div>' +
    band('CASUALTIES') + '<table style="' + FULLW + '">' + heads([['Outcome', 50], ['Fire service', 25], ['Others', 25]]) + '<tr>' + td('Fire-related injuries') + td(r.hurtFire, 'text-align:center') + td(r.hurtOther, 'text-align:center') + '</tr><tr>' + td('Incident-related fatalities') + td(r.deadFire, 'text-align:center') + td(r.deadOther, 'text-align:center') + '</tr></table>' +
    '<div style="margin-top:12px">' + boxes([[['Officer in charge', c.oic, 50], ['Report prepared by', by, 50]]]) + '</div>' + band('APPARATUS AND PERSONNEL') + '<table style="' + FULLW + 'font-size:8.5pt">' + heads([['Unit ID', 12], ['Resp.', 7], ['Driver / operator', 21], ['Officer', 21], ['Crew line numbers', 39]]) + units + '</table>' +
    '<div style="margin-top:12px">' + boxes([[['Aid given / received code', r.aid, 34], ['Mutual aid department IDs', r.aidIds, 66]]]) + '</div><div style="font-style:italic;font-size:8.5pt;margin-top:6px">Aid codes: N none; 1 automatic aid given; 2 automatic aid received; 3 mutual aid given; 4 mutual aid received; 5 other aid given.</div>' +
    '<div style="page-break-before:always">' + band('INCIDENT NARRATIVE') + boxes([[['Incident number', c.number, 50], ['Date', usDate(c.date), 50]]]) + '</div><table style="' + FULLW + 'margin-top:12px"><tr style="page-break-inside:auto"><td style="' + EDGE + 'height:290pt"><div style="font-size:6.5pt;font-weight:bold">NARRATIVE</div><div style="padding-top:4px;line-height:1.35">' + esc(r.narrative || '').replace(/\n/g, '<br>') + '</div></td></tr></table>' +
    band('EQUIPMENT OR VEHICLES INVOLVED') + '<table style="' + FULLW + '">' + heads([['Item', 14], ['Make / model', 25], ['Plate or serial number', 24], ['Details', 37]]) + ['Vehicle 1', 'Vehicle 2', 'Vehicle 3', 'Equipment'].map((n, k) => car(n, (r.cars || [])[k])).join('') + '</table>');
}
/* Everybody on the call, once each. Someone listed by two sources in two places is shown with both, and flagged. */
function everybody(c) {
  const by = {}, add = (source, l) => l.forEach(p => { const k = p.who.replace(/^\S*\d\S*\s+/, '').toLowerCase(); (by[k] = by[k] || { who: p.who, at: [] }).at.push({ source: source, unit: p.unit || 'No unit yet' }); });
  Object.keys(c.reports).forEach(k => add('Field Notes ' + c.reports[k].tablet, c.reports[k].people)); Object.keys(c.stations).sort().forEach(s => add('Station ' + s, c.stations[s].people));
  return Object.keys(by).map(k => { const p = by[k], kinds = {}; p.at.forEach(a => { if (a.unit !== 'No unit yet') { const u = /^Station/.test(a.unit) ? 'Station' : a.unit; if (!kinds[u] || a.unit !== 'Station 46') kinds[u] = a.unit; } }); p.units = Object.keys(kinds).map(u => kinds[u]); p.clash = p.units.length > 1; return p; }).sort((a, b) => a.who.localeCompare(b.who, 'en', { numeric: true }));
}
function allPage(c, all, fixed) {
  const clash = all.filter(p => p.clash), st = s => c.stations[s] ? c.stations[s].people.length + ' listed, by ' + c.stations[s].by + (c.stations[s].paper ? ' (typed in from paper)' : '') : 'Nothing filed';
  return formOf({ title: 'ATTENDANCE FOR THE RMS REPORT', under: 'Both stations and Field Notes together', fixed: fixed, right: ['OFFICER REPORT'] },
    '<div style="margin-top:12px">' + boxes([[['Run number', c.number, 25], ['Date', usDate(c.date), 25], ['CAD #', c.cad, 25], ['People', String(all.length), 25]], [['Address', c.address, 50], ['Officer in charge', c.oic, 50]], [['Station 1', st('1'), 34], ['Station 2', st('2'), 33], ['Field Notes', (c.notes || notesOf(c)).join(', ') || 'None', 33]]]) + '</div>' +
    (clash.length ? '<div style="border:2px solid #000;padding:6px 8px;margin-top:12px"><b>Check before filing in the RMS:</b><br>' + clash.map(p => esc(p.who + ': ' + p.at.map(a => a.source + ' says ' + a.unit).join(', '))).join('<br>') + '</div>' : '') +
    band('EVERYBODY ON THE CALL, EACH COUNTED ONCE') + '<table style="' + FULLW + '">' + heads([['Line no.', 12], ['Name', 40], ['Where', 26], ['Unit in the RMS', 22]]) + all.map(p => '<tr>' + split(p.who).concat([p.units.join(' or ') || 'No unit yet', p.units.map(u => /^Station/.test(u) ? '46FIRE' : u).join(' or ')]).map(x => '<td style="' + EDGE + '">' + (x ? esc(x) : '&nbsp;') + '</td>').join('') + '</tr>').join('') + '</table><div style="margin-top:8px;font-weight:bold">Total: ' + all.length + '</div>');
}
/* ==== END PAGES ==== */
