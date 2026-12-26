// Runs the real receiver/Code.gs with a stand-in for Google Drive. Used by tests/sync.py only.
import { readFileSync } from 'node:fs'; import vm from 'node:vm'; import http from 'node:http'; import { createHash, randomUUID } from 'node:crypto';
const items = new Map(), props = new Map(); const cache = new Map(), mails = []; let mode = 'ok', posts = 0;
const signed = b => [...b].map(x => x > 127 ? x - 256 : x);
const iter = a => ({ hasNext: () => a.length > 0, next: () => a.shift() });
class Item {
  constructor(name, parent, bytes, mime) { Object.assign(this, { id: randomUUID(), name, parent, bytes, mime, desc: null, trash: false }); items.set(this.id, this); }
  getId() { return this.id } getName() { return this.name } isTrashed() { return this.trash } getDescription() { return this.desc } setDescription(d) { this.desc = d } setName(n) { this.name = n } getUrl() { return 'https://drive.example/' + this.id }
  getBlob() { return { mimeName: this.name, setName(n) { this.mimeName = n; return this }, getBytes: () => signed(this.bytes) } }
  kids(folder, n) { return iter([...items.values()].filter(x => x.parent === this && x.name === n && !x.bytes === folder)) }
  getFoldersByName(n) { return this.kids(true, n) } getFilesByName(n) { return this.kids(false, n) }
  createFolder(n) { return new Item(n, this) } createFile(b) { return new Item(b.name, this, Buffer.from(b.bytes.map(x => x & 255)), b.mime) }
}
const src = readFileSync(new URL('../receiver/Code.gs', import.meta.url), 'utf8');
const root = new Item('ATLAS 46 uploads'); items.delete(root.id); root.id = /UPLOADS = '(.+?)'/.exec(src)[1]; items.set(root.id, root);
const byId = id => { if (!items.has(id)) throw new Error('not found'); return items.get(id) };
const ctx = vm.createContext({ console: { log() {}, error: e => console.error(e) }, DriveApp: { getFolderById: byId, getFileById: byId },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
  Drive: { Files: { update: (_, id, b) => { byId(id).bytes = Buffer.from(b.bytes.map(x => x & 255)); } } }, CacheService: { getScriptCache: () => ({ get: k => cache.get(k), put: (k, v) => cache.set(k, v) }) }, MailApp: { sendEmail: m => mails.push({ to: m.to, subject: m.subject, body: m.body, reply: m.replyTo || '', attached: m.attachments.map(a => a.mimeName) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this } }) },
  Utilities: { DigestAlgorithm: { SHA_256: 1 }, sleep() {}, getUuid: randomUUID, base64Decode: s => signed(Buffer.from(s, 'base64')), newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
    computeDigest: (_, v) => signed(createHash('sha256').update(typeof v === 'string' ? v : Buffer.from(v.map(x => x & 255))).digest()) } });
ctx.Sheets = { Spreadsheets: { Values: { get: id => { byId(id); return { values: people } } } } }; let people = [];
vm.runInContext(src, ctx); vm.runInContext('setUp()', ctx);
const answers = new Map();
http.createServer((q, r) => {
  const cors = { 'Access-Control-Allow-Origin': '*' };
  if (q.url.startsWith('/answer/')) { r.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); return r.end(answers.get(q.url)); }
  let b = ''; q.on('data', d => b += d); q.on('end', () => {
    if (q.url === '/peek') return r.end(JSON.stringify({ mails, code: props.get('SETUP_CODE'), posts, files: [...items.values()].filter(x => x.bytes && !x.trash && !x.sheet).map(x => ({ folder: x.parent.name, name: x.name, b64: x.bytes.toString('base64') })) }));
    if (q.url.startsWith('/mode/')) { mode = q.url.slice(6); return r.end(); }
    if (q.url === '/people') { people = JSON.parse(b); if (![...items.values()].some(x => x.name === 'ATLAS 46 active members')) new Item('ATLAS 46 active members', root, Buffer.from('x')).sheet = true; return r.end(); }
    if (q.url === '/block') { for (const k of props.keys()) if (k.startsWith('tablet')) props.delete(k); return r.end(); }
    if (q.method === 'OPTIONS') { r.writeHead(405); return r.end(); } // Google does not answer these
    posts++;
    if (mode === 'portal') { r.writeHead(200, { ...cors, 'Content-Type': 'text/html' }); return r.end('<html>Sign in to Wi-Fi</html>'); }
    if (mode === 'damage') { const o = JSON.parse(b); if (o.data) o.data = 'AAAA' + o.data.slice(4); b = JSON.stringify(o); }
    ctx.E = { postData: { contents: b } }; const out = vm.runInContext('doPost(E)', ctx).t;
    if (mode === 'lostanswer') return q.socket.destroy(); // filed in Drive, but the tablet never hears back
    setTimeout(() => { const at = '/answer/' + randomUUID(); answers.set(at, out); r.writeHead(302, { ...cors, Location: at }); r.end(); }, mode === 'slow' ? 1500 : 0);
  });
}).listen(+process.argv[2] || 0, '127.0.0.1', function () { console.log(this.address().port) });
