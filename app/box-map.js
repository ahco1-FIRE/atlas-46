/* Box Info: the township map with every fire box on it. It is the one ATLAS map from atlas-map.js, opened with the boxes on. This file only says which box was tapped. Works with no signal. */
'use strict';
const BOXMAP = (() => {
  const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let book = null, map = null, busy = false, tick = 0, unfind = () => {}; const LAYER = ATLASMAP.layers;
  const say = t => { $('bmsay').textContent = t; $('bmsay').hidden = !t; };
  function told(x, y, far, me) {
    const inn = book.town.length ? book.inTown(x, y) : '', j = book.closest(x, y, 800), hit = FIREBOX.at(book, x, y, inn || (j >= 0 ? book.townOf(j) : ''), far || 0), k = $('bmcard'), d = el('div'); map.pin(me ? null : { x, y }); k.hidden = false; k.replaceChildren(d);
    const c = book.cross(x, y, '', 400), where = `${me ? `You are here, good to about ${GPS.far(me)}` : 'Here'}${c ? `: ${c.road}` : ''}`, off = hit && !book.zonesAt(x, y).length ? FIREBOX.edge(book, hit.b, x, y) : 0;
    if (off > 1000) return d.append(el('b', '', 'No Box Drawn Here'), el('span', '', `Closest is ${hit.b.n}, ${off < 2640 ? `${Math.round(off / 100) * 100} ft` : `${(off / 5280).toFixed(1)} miles`} away.`), el('small', '', where));
    if (!hit) return d.append(el('b', '', 'No Box Here'), el('span', '', inn ? 'Inside the township, but no box is drawn here.' : 'Outside every box we have.'), el('small', '', where));
    d.append(el('b', '', hit.name), el('span', '', hit.b.s || hit.b.t || (hit.b.i || []).join(', ')), el('small', '', [hit.small, where].filter(Boolean).join(' '))); const g = el('button', 'pick', 'View Box'); g.id = 'bmview'; g.onclick = () => { location.hash = hit.b.n.slice(4); }; k.append(g);
  }
  function whole(b) { const l = b.town.length ? b.town : b.D.zones.filter(z => !z.co).map(z => z.p), X = [], Y = []; l.forEach(p => { for (let i = 0; i < p.length; i += 2) { X.push(p[i]); Y.push(p[i + 1]); } }); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }
  function fit() { const [a, b, c, d] = whole(book), s = map.state(); map.go((a + c) / 2, (b + d) / 2, Math.min(s.w / ((c - a) * book.squeeze), (s.h - 70) / (d - b)) / PLANS.YARD * .95); }
  async function start(b) {
    book = b; $('boxmap').hidden = false; document.body.classList.add('mapped'); if (map) { map.fit(); return; } if (busy) return; busy = true;
    const m = await ATLASMAP.open($('bmap'), { say, bounds: whole, start: { layers: ['boxes', 'stations'] }, tap: (x, y) => { closeMe(); told(x, y); }, shown: q => { map = q; } }).catch(err => { console.error(err); return 'bad'; }); busy = false;
    if (!m || m === 'bad') { $('bmcard').hidden = false; $('bmcard').replaceChildren(el('div', '', m ? 'The map could not be opened. A fresh copy comes by itself on Wi-Fi.' : 'The map is not on this tablet yet. It comes from the company Drive on Wi-Fi.')); return; }
    $('bmcard').hidden = true; const f = book.D.boxes && book.D.boxes.dates && book.D.boxes.dates.lines; $('bmdate').textContent = [f && `Box lines: ${FIREBOX.dated(f, true)}`, ATLASMAP.version()].filter(Boolean).join('. '); $('bmview2').hidden = !ATLASMAP.views.any; self.boxMap = map;
  }
  function closeMe() { tick++; unfind(); if (map) map.me(null); say(''); }
  function stop() { closeMe(); $('boxmap').hidden = true; document.body.classList.remove('mapped'); }
  function mine() {
    unfind(); const t = ++tick; if (!map) return; say(GPS.offline() ? 'Finding this tablet. With no internet the first time can take 2 to 4 minutes. Stay outside.' : 'Finding this tablet. It works best outdoors.');
    unfind = map.locate({
      step: p => { if (t !== tick) return; say(!p ? 'No position yet. Check that Location is on, and stand outside.' : p.rough ? `ROUGH so far: only good to about ${GPS.far(p.acc)}. Still looking.` : `Good to about ${GPS.far(p.acc)}. Making sure...`); },
      good: p => { if (t !== tick) return; say(''); map.go(p.x, p.y, Math.max(.1, map.state().m)); told(p.x, p.y, p.far * PLANS.FEET, p.far); },
      end: (why, p) => { if (t === tick) say(p ? `Could not do better than about ${GPS.far(p.acc)}. Stand in the open and try again.` : why); }
    });
  }
  LAYER.watch(() => { $('bmall').after(...['hydrants', 'landing'].map(id => { const old = $('bmbar').querySelector(`[data-layer=${id}]`), b = LAYER.button(id); if (old) old.remove(); return b; })); });
  $('bmall').onclick = () => { if (!map) return; closeMe(); map.pin(null); $('bmcard').hidden = true; fit(); }; $('bmme').onclick = mine; $('bmin').onclick = () => map && map.zoom(1.7); $('bmout').onclick = () => map && map.zoom(1 / 1.7);
  $('bmsun').onclick = () => map && ATLASMAP.sun.flip(); ATLASMAP.sun.watch(v => $('bmsun').setAttribute('aria-pressed', v)); $('bmview2').onclick = () => { $('bmviews').hidden = !$('bmviews').hidden; };
  ATLASMAP.views.watch(v => { $('bmview2').setAttribute('aria-pressed', v !== 'map'); $('bmviews').replaceChildren(...ATLASMAP.views.buttons(() => { $('bmviews').hidden = true; })); });
  /* New map data waits while a box is open on the map. */
  const quiet = () => $('boxmap').hidden || $('bmcard').hidden && $('bmsay').hidden && $('bmviews').hidden;
  return { start, stop, quiet };
})();
