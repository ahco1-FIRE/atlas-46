/* ATLAS 46 receiver. Runs inside Google Apps Script under a company account and files uploads into the locked "ATLAS 46 uploads" shared drive.
   This file is public. The setup code and tablet keys live only in Script Properties, never here.

   First time: run setUp once and read the setup code in the log.
   Block a lost tablet: Project Settings, Script Properties, delete the line that starts with "tablet" and shows its name.
   Change the setup code: delete the SETUP_CODE line there, then run setUp again. Linked tablets keep working. */
const UPLOADS = '0AGwtbw8pIFXLUk9PVA';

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

function put(q) {
  const p = PropertiesService.getScriptProperties(), slot = 'tablet ' + hash(String(q.key)), saved = p.getProperty(slot);
  if (!saved) return { ok: false, why: 'key', message: 'This tablet is not allowed to upload.' };
  const tablet = JSON.parse(saved), name = clean(q.name, 150), bytes = Utilities.base64Decode(q.data);
  if (!name || !/^[0-9a-f-]{36}$/.test(q.id)) return { ok: false, why: 'server', message: 'The entry was not complete.' };
  if (hash(bytes) !== q.sha) return { ok: false, why: 'server', message: 'The upload was damaged on the way.' };

  let folder = null;
  try { folder = DriveApp.getFolderById(tablet.folder); if (folder.isTrashed()) folder = null; } catch (err) { folder = null; }
  if (!folder) { folder = folderFor(tablet.name); tablet.folder = folder.getId(); p.setProperty(slot, JSON.stringify(tablet)); }

  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    /* If the tablet lost signal before it heard "arrived", it sends again. Never file the same thing twice. */
    const mark = 'ATLAS 46 entry ' + q.id + ' fingerprint ' + q.sha, same = folder.getFilesByName(name);
    while (same.hasNext()) {
      const f = same.next();
      if (!f.isTrashed() && (f.getDescription() === mark || hash(f.getBlob().getBytes()) === q.sha)) return { ok: true, sha: q.sha, again: true };
    }
    const file = folder.createFile(Utilities.newBlob(bytes, clean(q.mime.replace('/', '_'), 60).replace('_', '/') || 'application/octet-stream', name));
    file.setDescription(mark);
    /* Read it back out of Drive. Only a matching copy lets the tablet clear its own. */
    return { ok: true, sha: hash(DriveApp.getFileById(file.getId()).getBlob().getBytes()) };
  } finally { lock.releaseLock(); }
}
