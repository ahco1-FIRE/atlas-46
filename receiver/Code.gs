/* ATLAS 46 receiver. Runs inside Google Apps Script under a company account and files uploads into the locked "ATLAS 46 uploads" shared drive.
   This file is public. The setup code and tablet keys live only in Script Properties, never here.

   First time: run setUp once and read the setup code in the log.
   Block a lost tablet: Project Settings, Script Properties, delete the line that starts with "tablet" and shows its name.
   Needs the Drive API and Sheets API turned on under Services (already listed in appsscript.json).
   After an update: run check and read the log before deploying.
   The report log is a Google Sheet named "ATLAS 46 report log" at the top of the uploads drive. It is made and kept up to date here.
   Reports expire 60 days after their last change. Run turnOnDeleting or turnOffDeleting to choose whether expired ones go to the Trash or are only marked.
   Approved 26 December 2026, as reported by Lt. Beim: these are working notes, and the RMS holds the official report. To save one, type Yes under Keep in the log.
   Change the setup code: delete the SETUP_CODE line there, then run setUp again. Linked tablets keep working. */
const COMPANY = '@ahco1.com'; /* Reports can only be emailed to company addresses. */
const UPLOADS = '0AGwtbw8pIFXLUk9PVA';
const EXPIRE_DAYS = 60;

function setUp() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('SETUP_CODE')) {
    const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
    p.setProperty('SETUP_CODE', raw.slice(0, 12).map(b => letters[(b & 255) % letters.length]).join(''));
  }
  console.log('Upload folder found: ' + DriveApp.getFolderById(UPLOADS).getName());
  console.log('Setup code: ' + p.getProperty('SETUP_CODE').replace(/(.{4})(?=.)/g, '$1-'));
}

function doGet() { return reply({ ok: true, message: 'ATLAS 46 receiver is on.' }); }

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.do === 'setup') return reply(link(q));
    if (q.do === 'put') return reply(put(q));
    if (q.do === 'mail') return reply(mail(q));
    if (q.do === 'log') return reply(log(q));
    if (q.do === 'roster') return reply(roster(q));
    return reply({ ok: false, why: 'server', message: 'Unknown request.' });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, why: 'server', message: 'The company Drive had a problem.' });
  }
}

const reply = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const hash = v => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
const clean = (s, n) => String(s || '').replace(/[^\w .,()-]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

function link(q) {
  const p = PropertiesService.getScriptProperties(), code = p.getProperty('SETUP_CODE');
  if (!code || hash(String(q.code)) !== hash(code)) { Utilities.sleep(1500); return { ok: false, why: 'code', message: 'That setup code is not right.' }; }
  const name = clean(q.tablet, 40);
  if (!name) return { ok: false, why: 'code', message: 'Type who this tablet is for.' };
  const key = Utilities.getUuid() + Utilities.getUuid();
  p.setProperty('tablet ' + hash(key), JSON.stringify({ name: name, folder: folderFor(name).getId(), linked: new Date().toISOString() }));
  return { ok: true, key: key, tablet: name };
}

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

function put(q) {
  const tablet = tabletFor(q);
  if (!tablet) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  const name = clean(q.name, 150), bytes = Utilities.base64Decode(q.data);
  if (!name || !isId(q.id) || (q.folder && !isId(q.folder.id))) return { ok: false, why: 'server', message: 'The entry was not complete.' };
  if (hash(bytes) !== q.sha) return { ok: false, why: 'server', message: 'The upload was damaged on the way.' };

  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const folder = q.folder ? reportFolder(tablet, q.folder) : tablet;
    /* If the tablet lost signal before it heard "arrived", it sends again. Never file the same thing twice. */
    const mark = 'ATLAS 46 entry ' + q.id + ' fingerprint ' + q.sha, same = folder.getFilesByName(name);
    const blob = Utilities.newBlob(bytes, clean(String(q.mime).replace('/', '_'), 60).replace('_', '/') || 'application/octet-stream', name);
    let file = null;
    while (same.hasNext() && !file) {
      const f = same.next();
      if (f.isTrashed()) continue;
      if (f.getDescription() === mark || hash(f.getBlob().getBytes()) === q.sha) return { ok: true, sha: q.sha, again: true };
      if (q.replace) file = f;
    }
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
function members(mail) {
  const found = DriveApp.getFolderById(UPLOADS).getFilesByName('ATLAS 46 active members');
  while (found.hasNext()) {
    const f = found.next(); if (f.isTrashed()) continue;
    const rows = Sheets.Spreadsheets.Values.get(f.getId(), 'A2:D300').values || [];
    return rows.map(r => (mail ? [r[0], r[1], r[2], r[3]] : [r[0], r[1]]).map(x => String(x == null ? '' : x).trim().slice(0, 60))).filter(r => r[1]);
  }
  return null;
}

/* ---- the report log: one line for every report from every tablet, so nobody has to know which tablet made it. Columns A to N are written here. "Keep" and "Notes" belong to people and are never touched. ---- */
const LOG = 'ATLAS 46 report log', HEADS = ['Date', 'AHCO Call #', 'CAD #', 'Address', 'Type of call', 'Officer in charge', 'Written by', 'People', 'Photos', 'Tablet', 'Folder', 'Last change', 'Expires', 'Check', 'Keep (type Yes)', 'Notes', 'Report ID'];
const COL = { ahco: 1, cad: 2, tablet: 9, link: 10, expires: 12, check: 13, keep: 14, id: 16 };
function logSheet() {
  const p = PropertiesService.getScriptProperties(), known = p.getProperty('LOG_SHEET');
  if (known) try { if (!DriveApp.getFileById(known).isTrashed()) return known; } catch (err) { /* made again below */ }
  const found = DriveApp.getFolderById(UPLOADS).getFilesByName(LOG); let id = null;
  while (found.hasNext() && !id) { const f = found.next(); if (!f.isTrashed()) id = f.getId(); }
  if (!id) {
    id = Drive.Files.create({ name: LOG, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [UPLOADS] }, null, { supportsAllDrives: true }).id;
    Sheets.Spreadsheets.Values.update({ values: [HEADS] }, id, 'A1:Q1', { valueInputOption: 'RAW' });
    const tab = Sheets.Spreadsheets.get(id).sheets[0].properties.sheetId;
    Sheets.Spreadsheets.batchUpdate({ requests: [
      { updateSheetProperties: { properties: { sheetId: tab, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } },
      { repeatCell: { range: { sheetId: tab, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } },
      { setBasicFilter: { filter: { range: { sheetId: tab, startRowIndex: 0, startColumnIndex: 0, endColumnIndex: HEADS.length } } } },
    ] }, id);
  }
  p.setProperty('LOG_SHEET', id); return id;
}
const logRows = id => (Sheets.Spreadsheets.Values.get(id, 'A2:Q5000').values || []).map(r => HEADS.map((_, n) => String(r[n] == null ? '' : r[n])));
const dayOf = t => Utilities.formatDate(new Date(t), 'America/New_York', 'yyyy-MM-dd');
/* "26-00999", "26 999" and "26-999" are the same call. */
const callKey = s => String(s || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).map(x => x.replace(/^0+(?=.)/, '')).join('-');
/* Words only. RAW means a cell that starts with = stays plain text and can never run as a formula. */
const words = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);

function log(q) {
  const tablet = tabletFor(q), r = q.report || {};
  if (!tablet) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  if (!q.folder || !isId(q.folder.id)) return { ok: false, why: 'server', message: 'The entry was not complete.' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const folder = reportFolder(tablet, q.folder), id = logSheet(), rows = logRows(id), at = rows.findIndex(x => x[COL.id] === q.folder.id);
    const line = [words(r.date, 10), words(r.number, 30), words(r.cad, 30), words(r.address, 120), words(r.type, 160), words(r.by, 60), words(r.writer, 60), words(r.people, 5), words(r.photos, 5), words(tablet.getName() + (r.tablet ? ' ' + r.tablet : ''), 60), folder.getUrl(), dayOf(Date.now()), dayOf(Date.now() + EXPIRE_DAYS * 864e5), ''];
    const full = at < 0 ? [...line, '', '', q.folder.id] : [...line, ...rows[at].slice(COL.keep)];
    if (at < 0) { Sheets.Spreadsheets.Values.append({ values: [full] }, id, 'A1:Q1', { valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS' }); rows.push(full); }
    else { Sheets.Spreadsheets.Values.update({ values: [line] }, id, 'A' + (at + 2) + ':N' + (at + 2), { valueInputOption: 'RAW' }); rows[at] = full; }
    checks(id, rows);
    return { ok: true };
  } finally { lock.releaseLock(); }
}
/* The Check column: two reports for one call, and reports past their date. */
function checks(id, rows) {
  const today = dayOf(Date.now()), gone = r => /^Deleted/.test(r[COL.check]), groups = {};
  rows.forEach((r, n) => { if (!gone(r)) for (const [kind, c] of [['A', COL.ahco], ['C', COL.cad]]) { const k = callKey(r[c]); if (k) (groups[kind + k] = groups[kind + k] || new Set()).add(n); } });
  const say = rows.map((r, n) => {
    if (gone(r)) return r[COL.check];
    const same = new Set(); Object.keys(groups).forEach(k => { if (groups[k].has(n)) groups[k].forEach(m => { if (m !== n) same.add(m); }); });
    const out = []; if (same.size) out.push('SAME CALL as ' + [...same].sort((a, b) => a - b).map(m => 'report ' + rows[m][COL.id].slice(0, 8).toUpperCase() + ' from ' + rows[m][COL.tablet]).join(', '));
    if (r[COL.expires] && r[COL.expires] <= today) out.push(/^y/i.test(r[COL.keep].trim()) ? 'Past ' + EXPIRE_DAYS + ' days, being kept' : 'EXPIRED');
    return out.join('. ');
  });
  if (say.some((t, n) => t !== rows[n][COL.check])) Sheets.Spreadsheets.Values.update({ values: say.map(t => [t]) }, id, 'N2:N' + (rows.length + 1), { valueInputOption: 'RAW' });
  rows.forEach((r, n) => { r[COL.check] = say[n]; });
}
/* Once a day: mark what has expired. Deletes only if the switch is on, only folders this receiver made for that report, and only into the Trash, where Google keeps them 30 more days. */
function sweep() {
  const p = PropertiesService.getScriptProperties(), today = dayOf(Date.now());
  if (p.getProperty('SWEPT') === today || !p.getProperty('LOG_SHEET')) return;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(2000)) return;
  try {
    p.setProperty('SWEPT', today); const id = logSheet(), rows = logRows(id); checks(id, rows);
    if (p.getProperty('DELETE_EXPIRED') !== 'yes') return;
    const slots = p.getProperties(); let left = 20;
    rows.forEach((r, n) => {
      if (!/(^|\. )EXPIRED/.test(r[COL.check]) || !isId(r[COL.id]) || left-- <= 0) return;
      const slot = Object.keys(slots).find(k => k.indexOf('report ') === 0 && k.slice(-36) === r[COL.id]); if (!slot) return;
      let said;
      try { DriveApp.getFolderById(slots[slot]).setTrashed(true); p.deleteProperty(slot); said = 'Deleted ' + today; } catch (err) { said = (r[COL.check].split('EXPIRED')[0]) + 'EXPIRED, but this account is not allowed to delete. Give atlas@ the Content manager role, or delete the folder by hand'; }
      Sheets.Spreadsheets.Values.update({ values: [[said]] }, id, 'N' + (n + 2), { valueInputOption: 'RAW' });
    });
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
    const id = logSheet(), me = '00000000-0000-4000-8000-000000000046', before = logRows(id).length, at = () => logRows(id).findIndex(r => r[COL.id] === me);
    const line = ['SELF TEST', '=1+1', '', 'This line is made by the self-check. It can be deleted.']; while (line.length < HEADS.length - 1) line.push(''); line.push(me);
    if (at() < 0) Sheets.Spreadsheets.Values.append({ values: [line] }, id, 'A1:Q1', { valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS' });
    const r = logRows(id)[at()]; if (r[COL.ahco] !== '=1+1') throw new Error('words did not stay words'); checks(id, logRows(id));
    return before + ' lines before, ' + logRows(id).length + ' now';
  });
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
  const folder = reportFolder(tablet, q.folder), found = folder.getFilesByName('Report.pdf');
  if (!found.hasNext()) return { ok: false, why: 'server', message: 'The report has not reached Drive yet.' };
  const pdf = found.next().getBlob().setName(folder.getName() + '.pdf'), fits = pdf.getBytes().length < 20 * 1024 * 1024;
  const mail = { to: to, name: 'ATLAS 46', subject: 'ATLAS 46 report: ' + folder.getName(), attachments: fits ? [pdf] : [],
    body: (fits ? 'The report is attached.' : 'The report is too large to attach.') + '\r\n\r\nOfficer in charge of report: ' + (clean(q.by, 60) || 'not given') +
      '\r\n\r\nThese are working notes for the RMS report. They are not the official report.\r\n\r\nFull-size photos are in the company Drive, for those with access:\r\n' + folder.getUrl() + '\r\n' };
  if (isMail(q.reply)) mail.replyTo = String(q.reply).trim().toLowerCase();
  MailApp.sendEmail(mail);
  sent.put('mail ' + q.id, '1', 21600);
  return { ok: true };
}
