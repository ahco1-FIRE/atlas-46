// Runs the real receiver/Code.gs with a stand-in for Google Drive. Used by tests/sync.py only.
import { readFileSync } from 'node:fs'; import vm from 'node:vm'; import http from 'node:http'; import { createHash, randomUUID } from 'node:crypto';
const items = new Map(), props = new Map(); const cache = new Map(), mails = []; let reads = 0; const naps = []; let mode = 'ok', posts = 0, contributor = true, skip = 0, mailDown = false;
const signed = b => [...b].map(x => x > 127 ? x - 256 : x);
const iter = a => ({ hasNext: () => a.length > 0, next: () => a.shift() });
class Item {
  constructor(name, parent, bytes, mime) { Object.assign(this, { id: randomUUID(), name, parent, bytes, mime, desc: null, trash: false }); items.set(this.id, this); }
  getId() { return this.id } getLastUpdated() { return 'today' } getMimeType() { return this.mime } getSize() { return this.bytes.length }  getName() { return this.name } isTrashed() { return this.trash } getDescription() { return this.desc } setDescription(d) { this.desc = d } setName(n) { this.name = n } setTrashed(t) { if (contributor) throw new Error('not allowed'); this.trash = t } getUrl() { return this.bytes ? 'https://drive.google.com/file/d/' + this.id + '/view?usp=drivesdk' : 'https://drive.google.com/drive/folders/' + this.id }
  getBlob() { const f = this, mk = n => ({ name: n, mimeName: n, mime: f.mime, bytes: signed(f.bytes), setName(x) { this.name = this.mimeName = x; return this }, copyBlob() { return mk(this.name) }, getBytes: () => signed(f.bytes), getDataAsString: () => f.bytes.toString() }); return mk(this.name) }
  kids(folder, n) { return iter([...items.values()].filter(x => x.parent === this && x.name === n && !x.bytes === folder)) }
  getFoldersByName(n) { return this.kids(true, n) } getFilesByName(n) { return this.kids(false, n) }
  getFolders() { return iter([...items.values()].filter(x => x.parent === this && !x.bytes)) }
  top() { let t = this; while (t.parent) t = t.parent; return t } getFiles() { return iter([...items.values()].filter(x => x.parent === this && x.bytes && !x.sheet)) } makeCopy(n, to) { return new Item(n, to, Buffer.from(this.bytes), this.mime) }
  moveTo(to) { if (contributor) throw new Error('not allowed'); if (this.top() !== to.top()) throw new Error('Google does not let this account move a folder to another shared drive'); this.parent = to } getParents() { return iter(this.parent ? [this.parent] : []) }
  createFolder(n) { return new Item(n, this) } createFile(b) { return new Item(b.name, this, Buffer.from(b.bytes.map(x => x & 255)), b.mime) }
}
const src = readFileSync(new URL('../receiver/Code.gs', import.meta.url), 'utf8');
const root = new Item('ATLAS 46 uploads'); items.delete(root.id); root.id = /UPLOADS = '(.+?)'/.exec(src)[1]; items.set(root.id, root);
const byId = id => { if (!items.has(id)) throw new Error('not found'); return items.get(id) };
const ctx = vm.createContext({ console: { log() {}, error: e => console.error(e) }, DriveApp: { getFolderById: byId, getFileById: byId, createFolder: n => { const x = new Item(n, null); x.own = true; return x; } },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: k => props.delete(k), getProperties: () => Object.fromEntries(props) }) },
  Drive: { Files: { create: m => { const x = new Item(m.name, byId(m.parents[0]), Buffer.from('x')); x.sheet = true; x.grid = []; return { id: x.id } }, update: (_, id, b) => { byId(id).bytes = Buffer.from(b.bytes.map(x => x & 255)); } }, Permissions: { create: (b, id) => { const x = byId(id); (x.shared = x.shared || []).push({ id: randomUUID(), mail: b.emailAddress, role: b.role }); return x.shared.at(-1); }, remove: (id, pid) => { byId(id).shared = byId(id).shared.filter(p => p.id !== pid); } } }, CacheService: { getScriptCache: () => ({ get: k => cache.get(k), put: (k, v) => cache.set(k, v) }) }, MailApp: { getRemainingDailyQuota: () => 100, sendEmail: m => { if (mailDown) throw new Error('Service invoked too many times'); return mails.push({ to: m.to, bcc: m.bcc || '', subject: m.subject, body: m.body, html: m.htmlBody || '', reply: m.replyTo || '', attached: m.attachments.map(a => a.mimeName) }) } },
  LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this } }) },
  Utilities: { DigestAlgorithm: { SHA_256: 1 }, formatDate: d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(+d + skip * 864e5)), sleep(ms) { naps.push(ms); }, getUuid: randomUUID, base64Encode: b => Buffer.from(b.map(x => x & 255)).toString('base64'), base64Decode: s => signed(Buffer.from(s, 'base64')), newBlob: (b, mime, name) => ({ bytes: typeof b === 'string' ? signed(Buffer.from(b)) : b, mime, name, getAs(m) { return ctx.Utilities.newBlob('%PDF' + b, m, name) }, setName(n) { this.name = this.mimeName = n; return this }, copyBlob() { return ctx.Utilities.newBlob(b, mime, name) } }),
    computeDigest: (_, v) => signed(createHash('sha256').update(typeof v === 'string' ? v : Buffer.from(v.map(x => x & 255))).digest()) } });
let people = [];
// A small stand-in for Google Sheets: values only, by A1 range. The member list and the report log are separate sheets.
const num = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt() - 64, 0) - 1, spot = a => { const m = /^(?:'?[\w ]+'?!)?([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(a); return { c: num(m[1]), r: +m[2] - 1, c2: num(m[3] || m[1]), r2: +(m[4] || m[2]) - 1 } };
const gridOf = id => byId(id).grid, title = new Map(), asked = [];
const raw = (o, b) => { if (o.valueInputOption !== 'RAW' && !b.values.every(r => r.every(v => /^=HYPERLINK\("https:\/\/drive\.google\.com\/[\w\/?=.&-]+","Open folder"\)$/.test(v)))) throw new Error('must be RAW') };
const putAll = (b, id, a) => { const g = gridOf(id), p = spot(a); b.values.forEach((row, n) => { while (g.length <= p.r + n) g.push([]); const line = g[p.r + n]; row.forEach((v, k) => { while (line.length <= p.c + k) line.push(''); line[p.c + k] = v; }); }); };
let gets = 0, busy = 0, breakAt = ''; ctx.Sheets = { Spreadsheets: { get: id => ({ sheets: [{ properties: { sheetId: 0, title: title.get(id) || 'Sheet1', gridProperties: { rowCount: 1000, columnCount: 26 } } }] }), batchUpdate: (b, id) => { b.requests.forEach(q => { asked.push(Object.keys(q)[0]); if (q.updateSheetProperties && q.updateSheetProperties.properties.title) title.set(id, q.updateSheetProperties.properties.title); }); }, Values: {
  clear: (_, id) => { gridOf(id).length = 0 }, batchUpdate: (b, id) => { raw(b, { values: [] }); if (b.valueInputOption !== 'RAW') throw new Error('must be RAW'); b.data.forEach(d => putAll(d, id, d.range)); },
  get: (id, a) => { if (/A1:AZ6000/.test(a)) reads++; const g = byId(id).grid; if (!g) return { values: people }; const p = spot(a); return { values: g.slice(p.r, p.r2 + 1).map(x => x.slice(p.c, p.c2 + 1)) } },
  update: (b, id, a, o) => { raw(o, b); if (!byId(id).grid) { const m = /^D(\d+)$/.exec(a); people[m[1] - 2][3] = b.values[0][0]; return; } putAll(b, id, a); } } } };
/* A spreadsheet with several tabs, for the attendance record. */
const books = new Map(); { const S = ctx.Sheets.Spreadsheets, V = S.Values, was = { get: S.get, bu: S.batchUpdate, vg: V.get, vb: V.batchUpdate }; let sid = 100;
  const cut = a => { const m = /^'(.+?)'!([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(a); return { tab: m[1], c: num(m[2]), r: m[3] - 1, c2: num(m[4] || m[2]), r2: (m[5] || m[3]) - 1 }; }, need = (id, t) => { const b = books.get(id), x = b && b.find(s => s.title === t); if (!x) throw new Error('Unable to parse range: ' + t); return x; };
  S.get = id => books.has(id) ? { sheets: books.get(id).map(t => ({ properties: { sheetId: t.id, title: t.title, gridProperties: { rowCount: t.size, columnCount: 12 } } })) } : was.get(id);
  S.batchUpdate = (b, id) => { if (!books.has(id) && byId(id).name !== 'ATLAS 46 attendance record') return was.bu(b, id); if (!books.has(id)) books.set(id, [{ id: 0, title: 'Sheet1', grid: [], size: 1000 }]); const l = books.get(id), by = n => l.find(t => t.id === n);
    b.requests.forEach(q => { if (q.addSheet) { const o = q.addSheet.properties; if (l.some(t => t.title === o.title)) throw new Error('already exists'); l.splice(o.index === undefined ? l.length : o.index, 0, { id: sid++, title: o.title, grid: [], size: o.gridProperties.rowCount }); } if (q.deleteSheet) l.splice(l.indexOf(by(q.deleteSheet.sheetId)), 1); if (q.appendDimension) by(q.appendDimension.sheetId).size += q.appendDimension.length; if (q.deleteDimension) { const d = q.deleteDimension.range; by(d.sheetId).grid.splice(d.startIndex, d.endIndex - d.startIndex); } }); };
  V.get = (id, a, o) => { if (!books.has(id)) return was.vg(id, a, o); const p = cut(a), g = need(id, p.tab).grid; return { values: g.slice(p.r, p.r2 + 1).map(x => x.slice(p.c, p.c2 + 1)) }; };
  V.batchUpdate = (b, id) => { if (!books.has(id)) return was.vb(b, id); b.data.forEach(d => { const p = cut(d.range), t = need(id, p.tab); d.values.forEach((row, n) => { if (p.r + n >= t.size) throw new Error('exceeds grid limits'); while (t.grid.length <= p.r + n) t.grid.push([]); const line = t.grid[p.r + n]; row.forEach((v, k) => { if (String(v)[0] === '=' && b.valueInputOption === 'RAW') throw new Error('a formula sent as plain words'); while (line.length <= p.c + k) line.push(''); line[p.c + k] = v; }); }); while (t.grid.length && t.grid[t.grid.length - 1].every(v => v === '')) t.grid.pop(); }); }; }
vm.runInContext(src, ctx); for (const f of ['Forms.gs', 'PdfLib.gs', 'Tally.gs']) vm.runInContext(readFileSync(new URL('../receiver/' + f, import.meta.url), 'utf8'), ctx); const MASTER = 'm'.repeat(64); props.set('master Test', createHash('sha256').update(MASTER).digest('hex'));
const ask = o => { ctx.E = { postData: { contents: JSON.stringify(o) } }; return JSON.parse(vm.runInContext('doPost(E)', ctx).t); };
for (const [o, n] of [[ctx.Sheets.Spreadsheets, 'get'], [ctx.Sheets.Spreadsheets.Values, 'get']]) { const real = o[n]; o[n] = (...a) => { if (busy > 0) { busy--; throw new Error("API call to sheets.spreadsheets.get failed with error: Quota exceeded for quota metric 'Read requests'"); } gets++; return real(...a); }; }
{ const real = ctx.Sheets.Spreadsheets.Values.batchUpdate; ctx.Sheets.Spreadsheets.Values.batchUpdate = (...a) => { if (breakAt && --breakAt === 0) { breakAt = ''; throw new Error('Google stopped here'); } return real(...a); }; }
const answers = new Map();
http.createServer((q, r) => {
  const cors = { 'Access-Control-Allow-Origin': '*' };
  if (q.url.startsWith('/answer/')) { r.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); return r.end(answers.get(q.url)); }
  let b = ''; q.on('data', d => b += d); q.on('end', () => {
    if (q.url === '/peek') return r.end(JSON.stringify({ mails, posts, files: [...items.values()].filter(x => x.bytes && !x.trash && !x.parent.trash && !x.sheet).map(x => ({ folder: x.parent.name, name: x.name, b64: x.bytes.toString('base64') })) }));
    if (q.url.startsWith('/code/')) { const name = decodeURIComponent(q.url.slice(6)); const old = ask({ do: 'admin', master: MASTER, act: 'list' }); [...old.devices, ...old.codes].filter(d => d.name === name).forEach(d => ask({ do: 'admin', master: MASTER, act: 'remove', slot: d.slot })); return r.end(ask({ do: 'admin', master: MASTER, act: 'code', name, person: 'Lt. Test' }).code); }
    if (q.url === '/runreports') { const x = new Item('Run Reports', null); props.set('RUN_REPORTS', x.id); return r.end(x.id); }
    if (q.url === '/props') return r.end(JSON.stringify(Object.fromEntries(props)));
    if (q.url.startsWith('/mode/')) { mode = q.url.slice(6); return r.end(); }
    if (q.url.startsWith('/uncache/')) { cache.delete(decodeURIComponent(q.url.slice(9))); return r.end(); }
    if (q.url === '/gets') { const n = gets; gets = 0; return r.end(String(n)); } // every sheet read since the last time this was asked
    if (q.url.startsWith('/busy/')) { busy = +q.url.slice(6); naps.length = 0; return r.end(); } // Google refuses this many sheet reads, the way it does when there were too many in a minute
    if (q.url === '/naps') return r.end(JSON.stringify(naps));
    if (q.url.startsWith('/break/')) { breakAt = +q.url.slice(7); return r.end(); } // the sheet write with this number fails, as if Google stopped in the middle
    if (q.url === '/reads') return r.end(String(reads));
    if (q.url === '/roles') return r.end(JSON.stringify(people));
    if (q.url === '/people') { people = JSON.parse(b); if (![...items.values()].some(x => x.name === 'ATLAS 46 active members')) new Item('ATLAS 46 active members', root, Buffer.from('x')).sheet = true; return r.end(); }
    if (q.url === '/pins') { const x = [...items.values()].find(x => x.name === 'ATLAS 46 map additions' && !x.trash); return r.end(JSON.stringify(x ? x.grid : [])); }
    if (q.url.startsWith('/pinstatus/')) { const [, , row, v] = q.url.split('/'); [...items.values()].find(x => x.name === 'ATLAS 46 map additions').grid[+row][0] = v; return r.end(); }
    if (q.url === '/log') { const x = [...items.values()].find(x => x.name === 'ATLAS 46 report log' && !x.trash); return r.end(JSON.stringify(x ? x.grid : [])); }
    if (q.url.startsWith('/oldname/')) { const n = decodeURIComponent(q.url.slice(9)); [...items.values()].filter(x => x.name === 'Field notes.pdf' && x.parent.name === n).forEach(x => { x.name = 'Report.pdf'; }); return r.end(); }
    if (q.url === '/oldlog') { const x = [...items.values()].find(x => x.name === 'ATLAS 46 report log' && !x.trash); x.grid.length = 0; x.grid.push(...JSON.parse(b)); title.set(x.id, 'Sheet1'); props.set('LOG_LOOK', ''); return r.end(); }
    if (q.url.startsWith('/cell/')) { const [, , row, col, v] = q.url.split('/'); [...items.values()].find(x => x.name === 'ATLAS 46 report log').grid[+row][+col] = decodeURIComponent(v); return r.end(); }
    if (q.url.startsWith('/nomail/')) { mailDown = q.url.endsWith('1'); return r.end(); }
    if (q.url === '/books') return r.end(JSON.stringify([...books].map(([id, l]) => ({ id, name: byId(id).name, folder: byId(id).parent && byId(id).parent.name, tabs: Object.fromEntries(l.map(t => [t.title, t.grid])) }))));
    if (q.url.startsWith('/clock/')) { ctx.LATER = +q.url.slice(7) * 60000; if (!ctx.CLOCK) { ctx.CLOCK = 1; vm.runInContext('{ const real = Date.now.bind(Date); Date.now = () => real() + LATER; }', ctx); } return r.end(); } /* so many minutes later */
    if (q.url.startsWith('/skip/')) { skip = +q.url.slice(6); return r.end(); }
    if (q.url.startsWith('/form/')) { const k = q.url.slice(6), f = new Item(k + '.pdf', root, Buffer.from(b, 'base64'), 'application/pdf'); const top = new Item('Division of Fire forms', null); f.parent = top; props.set(k, f.id); return r.end(f.id); } /* a company form in Drive */
    if (q.url.startsWith('/reform/')) { byId(props.get(q.url.slice(8))).bytes = Buffer.from(b, 'base64'); return r.end(); } /* somebody puts a new version of it in Drive */
    if (q.url.startsWith('/pdf/')) { const n = decodeURIComponent(q.url.slice(5)).split('|'), x = [...items.values()].filter(x => !x.trash && x.bytes && x.parent && x.name === n[1] && x.parent.name.includes(n[0])); return r.end(JSON.stringify(x.map(x => x.bytes.toString('base64')))); }
    if (q.url.startsWith('/prop/')) { const [, , k, v] = q.url.split('/'); props.set(k, v); return r.end(); }
    if (q.url.startsWith('/role/')) { contributor = q.url.endsWith('contributor'); return r.end(); }
    if (q.url === '/sweep') { try { props.delete('SWEPT'); vm.runInContext('sweep()', ctx); return r.end('ok'); } catch (e) { return r.end('ERR ' + e.stack); } }
    if (q.url === '/calls') { const x = [...items.values()].find(x => x.name === 'ATLAS 46 calls' && !x.trash); return r.end(JSON.stringify(x ? x.grid : [])); }
    if (q.url === '/tree') { const path = x => x.parent && x.parent !== root ? path(x.parent) + '/' + x.name : x.name, dead = x => x && (x.trash || dead(x.parent)); return r.end(JSON.stringify([...items.values()].filter(x => (x.parent || x.own) && !dead(x)).map(x => ({ path: path(x), shared: (x.shared || []).map(p => p.mail + ' ' + p.role), text: x.bytes && /attendance|Officer report|Call report|Run report, /.test(x.name) ? x.bytes.toString().slice(4) : '' })))); }
    if (q.url.startsWith('/run/')) { const said = []; ctx.console.log = t => said.push(t); vm.runInContext(q.url.slice(5) + '()', ctx); ctx.console.log = () => {}; return r.end(said.join()); }
    if (q.url === '/files') return r.end(JSON.stringify([...items.values()].filter(x => !x.trash && x.parent).map(x => [x.parent.name, x.name])));
    if (q.url === '/check') { const said = []; ctx.console.log = t => said.push(t); vm.runInContext('check()', ctx); ctx.console.log = () => {}; return r.end(JSON.stringify(said)); }
    if (q.url.startsWith('/drop/')) { const f = root.getFoldersByName('ATLAS 46 preplans'), at = f.hasNext() ? f.next() : root.createFolder('ATLAS 46 preplans'), n = decodeURIComponent(q.url.slice(6)), o = at.getFilesByName(n); while (o.hasNext()) o.next().trash = true; new Item(n, at, Buffer.from(b, 'base64')); return r.end(); }
    if (q.url === '/block') { for (const k of props.keys()) if (k.startsWith('tablet')) props.delete(k); return r.end(); }
    if (q.method === 'OPTIONS') { r.writeHead(405); return r.end(); } // Google does not answer these
    posts++;
    if (mode === 'portal') { r.writeHead(200, { ...cors, 'Content-Type': 'text/html' }); return r.end('<html>Sign in to Wi-Fi</html>'); }
    if (mode === 'damage') { const o = JSON.parse(b); if (o.data) o.data = 'AAAA' + o.data.slice(4); b = JSON.stringify(o); }
    ctx.E = { postData: { contents: b } }; vm.runInContext('[MADE_, READ_].forEach(o => Object.keys(o).forEach(k => delete o[k]))', ctx); /* Google starts fresh each time */ const out = vm.runInContext('doPost(E)', ctx).t;
    if (mode === 'lostanswer') return q.socket.destroy(); // filed in Drive, but the tablet never hears back
    setTimeout(() => { const at = '/answer/' + randomUUID(); answers.set(at, out); r.writeHead(302, { ...cors, Location: at }); r.end(); }, mode === 'slow' ? 1500 : 0);
  });
}).listen(+process.argv[2] || 0, '127.0.0.1', function () { console.log(this.address().port) });
