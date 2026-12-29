/* ATLAS Walkthrough: walk a building and fill in Form 23. Everything is saved as it is typed. Sending fills in the company's own Form 23 PDF, box by box. The form itself is never changed. */
'use strict';
const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let walk = null, step = 'building', saving = Promise.resolve(), urls = [];
const stateLine = () => { $('state').textContent = !walk.sent ? 'Saved on this tablet. Not sent yet.' : walk.changed > walk.sent ? 'Changed since it was sent. Send it again when you are done.' : waiting.has(walk.id) ? 'Saved on this tablet. Uploads by itself on Wi-Fi.' : `In the company Drive. Sent ${new Date(walk.sent).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`; };
/* What is still on the way. "In the company Drive" is only said once everything has left the upload line. */
let waiting = new Set(); const lineUp = async () => { const s = await ATLAS.status(); waiting = new Set(s.list.map(e => e.folder && e.folder.id)); };
let queued = false; /* quick typing is written once, with the newest answers */
function save() { walk.changed = Date.now(); if (queued) return saving; queued = true; const mine = walk; saving = saving.catch(() => {}).then(() => { queued = false; return WALKS.put(structuredClone(mine)); }); saving.then(stateLine, () => { $('state').textContent = 'NOT saved. This tablet may be out of space.'; }); return saving; }
function answer(k, t) { t = t.trim(); if (t) walk.v[k] = t; else delete walk.v[k]; delete walk.from[k]; save(); }
function draw() {
  $('tabs').replaceChildren(...STEPS.map(([id, name, l]) => { const b = el('button', l.some(([k]) => walk.v[k] && !walk.from[k]) || id === 'media' && walk.photos.length ? 'ok' : '', name); b.dataset.step = id; if (id === step) b.setAttribute('aria-current', 'step'); b.onclick = () => { step = id; draw(); scrollTo(0, 0); }; return b; }));
  const s = STEPS.find(q => q[0] === step); $('media').hidden = step !== 'media'; $('next').hidden = step === 'media'; $('fields').hidden = step === 'media'; stateLine(); $('fields').replaceChildren(...(step === 'building' ? [who()] : []), ...s[2].map(field)); if (step === 'media') photos();
}
function who() { const d = el('div', 'pair'); d.append(field(['Prepared By', 'Prepared by']), field(['Date', 'Date'])); return d; }
function field([k, name, quick, kind]) {
  const d = el('div', 'q'), l = el('label', '', name), i = el(kind === 'long' ? 'textarea' : 'input'), note = el('div', 'check'), right = el('button', 'small', 'Correct'); if (walk.from[k]) note.append(el('p', 'hint', `${walk.from[k]}. Check it.`), right); right.type = 'button'; right.onclick = () => { note.hidden = true; answer(k, i.value); }; i.value = walk.v[k] || ''; i.maxLength = kind === 'long' ? 900 : 160; i.autocomplete = 'off'; if (kind === 'long') i.rows = 5; if (kind === 'tel') i.type = 'tel'; i.dataset.box = k; note.hidden = !walk.from[k];
  let wait; i.oninput = () => { note.hidden = true; clearTimeout(wait); wait = setTimeout(() => { wait = 0; answer(k, i.value); if (k === 'Prepared By') try { localStorage.setItem('atlas46-by', i.value.trim()); } catch { /* only a convenience */ } }, 250); }; i.onchange = () => { clearTimeout(wait); if ((walk.v[k] || '') !== i.value.trim()) answer(k, i.value); };
  l.append(i); d.append(l, note); const put = t => { i.value = t; note.hidden = true; answer(k, t); };
  if (kind === 'yes') { const g = el('div', 'chips'); ['Yes', 'No'].forEach(t => { const b = el('button', '', t); b.type = 'button'; const mark = () => g.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', new RegExp('^' + q.textContent + '\\b').test(i.value))); b.onclick = () => { const rest = i.value.replace(/^(yes|no)\b[,. ]*/i, ''); put(t === 'No' ? 'No' : rest ? `Yes, ${rest}` : 'Yes'); mark(); }; g.append(b); if (t === 'No') mark(); }); d.append(g); if (k.startsWith('Hazardous')) d.append(el('p', 'hint', 'If yes, a Hazardous Materials form is needed too.')); }
  if (quick) { const g = el('div', 'chips'); quick.forEach(t => { const b = el('button', '', t); b.type = 'button'; b.onclick = () => { const now = i.value.trim(); if (now.toLowerCase().includes(t.toLowerCase())) return; put((now ? now + ', ' : '') + t); }; g.append(b); }); d.append(g); }
  return d;
}
/* ---- photos ---- */
async function photos() {
  const mine = walk, rows = []; urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  for (const p of walk.photos) { const b = await WALKS.photo(p.id); if (!b) continue; const li = el('li'), im = el('img'), d = el('div'), x = el('button', 'small', 'Delete'), s = el('select'), u = URL.createObjectURL(new Blob([b], { type: p.mime })); urls.push(u); im.src = u; im.alt = p.label || 'Photo'; ['Label', ...SIDES, 'Alarm panel', 'Knox box', 'Utilities', 'Roof', 'Hazard'].forEach(t => s.append(new Option(t, t === 'Label' ? '' : t))); s.value = p.label; s.setAttribute('aria-label', 'What the photo shows'); s.onchange = () => { p.label = s.value; save(); }; x.onclick = async () => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Tap again'; return; } walk.photos = walk.photos.filter(q => q !== p); await save(); await WALKS.dropPhoto(p.id); photos(); }; d.append(s); li.append(im, d, x); rows.push(li); }
  if (walk === mine) $('items').replaceChildren(...rows);
}
async function shrink(f) { try { const im = await createImageBitmap(f), k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im.close(); const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85)); return { bytes: await b.arrayBuffer(), mime: 'image/jpeg' }; } catch { return { bytes: await f.arrayBuffer(), mime: f.type || 'image/jpeg' }; } }
async function take(files) { for (const f of files) { const id = crypto.randomUUID(); try { const { bytes, mime } = await shrink(f); await WALKS.addPhoto(id, bytes); walk.photos.push({ id, label: '', mime }); await save(); } catch (err) { console.error(err); walk.photos = walk.photos.filter(p => p.id !== id); $('sent').textContent = 'That photo was NOT saved. This tablet may be out of space.'; break; } } photos(); }
for (const id of ['camera', 'photo']) $(id).onchange = async e => { const l = [...e.target.files]; await take(l); e.target.value = ''; };
/* ---- the form ---- */
const plain = t => t.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[^\n\x20-\x7e\u00a0-\u00ff]/g, '');
const lib = () => self.PDFLib ? Promise.resolve() : new Promise((ok, no) => { const s = el('script'); s.src = 'pdf-lib.js'; s.onload = ok; s.onerror = () => no(new Error('The PDF tool did not load')); document.head.append(s); });
async function form23(w) {
  const blank = await ATLAS.plans.file('form23.pdf'); if (!blank) throw new Error('blank'); await lib();
  const { PDFDocument, StandardFonts } = PDFLib, pdf = await PDFDocument.load(blank), form = pdf.getForm(), font = await pdf.embedFont(StandardFonts.Helvetica), long = [], v = { ...w.v };
  const put = (k, t, multi) => { const f = form.getTextField(k), r = f.acroField.getWidgets()[0].getRectangle(); let size = 9; if (multi) { const lines = z => t.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(font.widthOfTextAtSize(l, z) * 1.06 / (r.width - 6))), 0); while (size > 5.5 && lines(size) * size * 1.25 > r.height - 6) size -= .25; } else while (size > 6 && font.widthOfTextAtSize(t, size) > r.width - 6) size -= .25; f.setText(t); f.setFontSize(size); return multi || font.widthOfTextAtSize(t, size) <= r.width - 6; };
  for (const k in v) { if (k === 'Other Factors') continue; const t = plain(v[k]).replace(/\s*\n\s*/g, ' '); if (!put(k, t)) { long.push(`${BOXES.get(k) || k}: ${t}`); form.getTextField(k).setText('See Other Factors'); form.getTextField(k).setFontSize(8); } }
  const guess = Object.keys(w.from).filter(k => v[k] && k !== 'Business Address').map(k => BOXES.get(k) || k); const other = [plain(v['Other Factors'] || ''), ...long, guess.length ? `From records, not checked on site: ${guess.join(', ')}.` : ''].filter(Boolean).join('\n'); if (other) put('Other Factors', other, true); form.updateFieldAppearances(font); return pdf.save();
}
$('send').onclick = async () => {
  $('send').disabled = true; $('sent').textContent = 'Filling in the form'; try {
    await saving; const w = structuredClone(walk), bytes = await form23(w), folder = { id: w.id, name: `Walkthrough ${w.address}`.slice(0, 120) };
    await ATLAS.queue({ id: w.id, app: 'Walkthrough', by: w.v['Prepared By'] || '', title: `Form 23, ${w.address}`, folder, replace: true, files: [{ name: 'Form 23 Pre-Fire Plan.pdf', mime: 'application/pdf', bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }] });
    const done = new Set(w.photosSent || []); let n = 0; for (const p of w.photos) { n++; const key = p.id + p.label; if (done.has(key)) continue; await ATLAS.queue({ id: p.id, app: 'Walkthrough', by: w.v['Prepared By'] || '', title: `Photo ${n}, ${w.address}`, folder, replace: true, files: [{ name: `Photo ${n}.jpg`, mime: p.mime, bytes: await WALKS.photo(p.id) }] }); done.add(key); walk.photosSent = [...done]; }
    walk.sent = Math.max(Date.now(), w.changed); await WALKS.put(structuredClone(walk)); await lineUp(); $('sent').textContent = 'Saved. It goes to the company Drive by itself on Wi-Fi.'; stateLine();
  } catch (err) { console.error(err); $('sent').textContent = err.message === 'blank' ? 'The blank Form 23 is not on this tablet yet. It loads by itself on Wi-Fi. Your answers are saved.' : 'It could not be sent. Your answers are saved. Try again.'; } $('send').disabled = false;
};
$('erase').onclick = async () => { const b = $('erase'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete it from this tablet'; return; } await saving.catch(() => {}); await WALKS.drop(walk); location.replace('plans.html'); };
$('next').onclick = () => { step = STEPS[STEPS.findIndex(q => q[0] === step) + 1][0]; draw(); scrollTo(0, 0); };
async function open() {
  await lineUp().catch(() => {});
  const id = location.hash.slice(1), w = id && await WALKS.get(id); $('one').hidden = !w; $('all').hidden = !!w;
  if (w) { walk = w; walk.v.Date ||= new Date().toLocaleDateString('en-US'); $('title').textContent = w.address.split(',')[0]; $('toRecon').href = 'plans.html#q=' + encodeURIComponent(w.address); delete $('erase').dataset.sure; draw(); return; }
  const l = (await WALKS.all()).sort((a, b) => b.changed - a.changed); $('list').replaceChildren(...l.map(q => { const li = el('li'), a = el('a'); a.href = '#' + q.id; a.append(el('b', '', q.address), el('span', '', q.sent ? q.changed > q.sent ? 'Changed since it was sent' : waiting.has(q.id) ? 'Waiting for Wi-Fi' : 'In the company Drive' : 'Not sent yet')); li.append(a); return li; }));
}
addEventListener('hashchange', open); open(); ATLAS.start(() => { lineUp().then(() => { if (!walk || $('one').hidden) return open(); stateLine(); if (walk.sent >= walk.changed && !waiting.has(walk.id) && $('sent').textContent.startsWith('Saved.')) $('sent').textContent = 'It is in the company Drive.'; }).catch(() => {}); });
