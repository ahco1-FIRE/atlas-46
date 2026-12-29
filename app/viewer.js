/* Reading a document kept on the tablet: box cards and preplans. Shared by Recon and the Box Directory. */
'use strict';
function docButtons(list) {
  const g = el('div', 'docs'), seen = new Set();
  for (const [label, n] of list) { const d = book.D.docs[n]; if (!d || seen.has(label + n)) continue; seen.add(label + n); const b = el('button', '', label); b.onclick = () => openDoc(d, label, b); g.append(b); } return g.children.length ? g : null;
}
let doc = null, urls = [], view = { k: 1, x: 0, y: 0, fit: 1 };
async function openDoc(d, label, b) {
  const bytes = await ATLAS.plans.file(d.f); if (!bytes) { say('That document is not on this tablet yet. It loads by itself on Wi-Fi.'); b.disabled = true; return; }
  const pages = PLANS.pages(bytes.slice(d.o, d.o + d.z)); if (!pages.length) return say('That document did not load right. It is fetched again on Wi-Fi.');
  urls.forEach(u => URL.revokeObjectURL(u)); urls = pages.map(p => URL.createObjectURL(p)); doc = { at: 0, label }; $('viewer').hidden = false; $('vname').textContent = label; page(0);
}
function page(k) { doc.at = k; $('vimg').onload = fitPage; $('vimg').onerror = () => { if (doc) say('This page could not be opened.'); }; $('vimg').src = urls[k]; $('vpage').textContent = `${k + 1} of ${urls.length}`; $('vprev').disabled = !k; $('vnext').disabled = k === urls.length - 1; }
function place() { const b = $('vbox').getBoundingClientRect(), i = $('vimg'), w = i.naturalWidth * view.k, h = i.naturalHeight * view.k; view.x = w <= b.width ? (b.width - w) / 2 : Math.min(0, Math.max(b.width - w, view.x)); view.y = h <= b.height ? (b.height - h) / 2 : Math.min(0, Math.max(b.height - h, view.y)); i.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`; }
function fitPage() { const b = $('vbox').getBoundingClientRect(), i = $('vimg'); if (!i.naturalWidth) return; view = { x: 0, y: 0, k: Math.min(b.width / i.naturalWidth, b.height / i.naturalHeight) }; view.fit = view.k; place(); }
function closeDoc() { $('viewer').hidden = true; $('vimg').removeAttribute('src'); urls.forEach(u => URL.revokeObjectURL(u)); urls = []; doc = null; }
(() => { const v = $('vbox'), down = new Map(); let last = 0, moved = 0;
  const grow = (f, x, y) => { const k = Math.min(view.fit * 8, Math.max(view.fit, view.k * f)), r = k / view.k; view.x = x - (x - view.x) * r; view.y = y - (y - view.y) * r; view.k = k; place(); };
  const at = e => { const b = v.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  v.addEventListener('pointerdown', e => { v.setPointerCapture(e.pointerId); if (!down.size) moved = 0; down.set(e.pointerId, at(e)); });
  v.addEventListener('pointermove', e => { const was = down.get(e.pointerId); if (!was) return; const now = at(e), o = [...down.entries()].find(([k]) => k !== e.pointerId); moved += Math.hypot(now[0] - was[0], now[1] - was[1]); if (o) { const q = o[1], a = Math.hypot(was[0] - q[0], was[1] - q[1]), b = Math.hypot(now[0] - q[0], now[1] - q[1]); if (a > 10) grow(b / a, (now[0] + q[0]) / 2, (now[1] + q[1]) / 2); } else { view.x += now[0] - was[0]; view.y += now[1] - was[1]; place(); } down.set(e.pointerId, now); });
  const up = e => { const p = at(e); down.delete(e.pointerId); if (moved < 10 && !down.size && e.type === 'pointerup') { if (Date.now() - last < 350) { view.k > view.fit * 1.2 ? fitPage() : grow(3, ...p); last = 0; } else last = Date.now(); } }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); v.addEventListener('wheel', e => { e.preventDefault(); grow(Math.exp(-e.deltaY / 400), ...at(e)); }, { passive: false }); addEventListener('resize', () => { if (doc) fitPage(); }); })();
$('vclose').onclick = closeDoc; $('vprev').onclick = () => page(doc.at - 1); $('vnext').onclick = () => page(doc.at + 1);

