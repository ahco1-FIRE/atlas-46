/* My Location, and GPS Check. The rules for good and rough positions are in gps.js. */
'use strict';
let unfind = null;
function stopFind() { if (unfind) unfind(); unfind = null; $('finding').hidden = true; }
/* Looks for the tablet and shows how it is going. then(p, late): late means the officer opened something else while it was looking. */
function find(then) {
  stopFind(); const mine = busy, bar = $('finding'), text = $('findtext'), show = $('findshow'); let last = null;
  const use = (p, late) => { stopFind(); then({ coords: { latitude: p.lat, longitude: p.lng, accuracy: p.acc }, rough: p.rough }, late); };
  text.textContent = GPS.offline() ? 'Finding this tablet. With no internet the first time can take 2 to 4 minutes. Stay outside with a clear view of the sky.' : 'Finding this tablet. It works best outdoors.'; show.hidden = true; bar.hidden = false; $('note').hidden = true;
  show.onclick = () => last && use(last, false);
  unfind = GPS.start({
    step(p) { if (!p) { if (!last) text.textContent = 'No position yet. Check that Location is on, and stand outside.'; return; } last = p; show.hidden = !p.rough; text.textContent = p.rough ? `ROUGH so far: only good to about ${GPS.far(p.acc)}. Still looking. Stand in the open.` : `Good to about ${GPS.far(p.acc)}. Making sure...`; },
    good(p) { use(p, mine !== busy); },
    end(message, p) { unfind = null; if (p) { text.textContent = `Could not do better than about ${GPS.far(p.acc)}. Stand in the open and try again.`; show.hidden = false; return; } bar.hidden = true; say(message, 12000); }
  });
}
/* How good the position is, said first when it is bad. */
function howGood(me) {
  const again = el('button', 'back small', 'Update My Location'); again.id = 'again'; again.onclick = () => { closeCard(); $('where').click(); };
  return me.rough || me.far > GPS.ROUGH ? [fact(`ROUGH POSITION: only good to about ${GPS.far(me.far)}`, 'You could be anywhere in the blue circle. Do not give this to dispatch as exact.', '', 'red'), again] : [fact(`Good to about ${GPS.far(me.far)}`, 'Where this tablet was when you tapped. If you have moved, update it.', '', 'green'), again];
}

/* ---- GPS Check: proves a tablet can find itself with no internet, before anybody needs it ---- */
function gpsCheck() {
  stopFind(); $('toolbox').hidden = true; const t0 = Date.now(), all = []; let stop = null, clock = 0, result = null;
  const say1 = el('div', 'fact'), rows = el('dl', 'facts'), save = el('button', 'pick', 'Save This Result'), again = el('button', 'back', 'Start Over'), who = memory.get('atlas46-by') || ''; say1.id = 'gpssay'; rows.id = 'gpsrows'; save.id = 'gpssave'; save.hidden = true; again.onclick = () => { end(); gpsCheck(); };
  const end = () => { if (stop) stop(); stop = null; clearInterval(clock); }, tell = (b, s, c) => { say1.className = 'fact ' + c; say1.replaceChildren(el('b', '', b), el('span', '', s)); };
  const spread = () => { const l = all.slice(-30); let m = 0; for (const a of l) for (const b of l) m = Math.max(m, book.meters((a.lng - b.lng) * 1e5, (a.lat - b.lat) * 1e5, 0, 0)); return m; };
  function draw() {
    const p = all[all.length - 1], sec = Math.round((Date.now() - t0) / 1000), off = GPS.offline(), L = [['Internet', off ? 'Off' : 'ON: this does not prove GPS works without it'], ['Looking for', `${sec} seconds`]];
    if (p) { const x = (p.lng - book.D.from[0]) * 1e5, y = (p.lat - book.D.from[1]) * 1e5, j = book.closest(x, y, 800), m = book.mileAt(x, y, 45), P = book.D.places; L.push(['First position after', `${Math.round(p.took / 1000)} seconds`], ['Good to about', GPS.far(p.acc)], ['Readings', `${all.length}. The last ones stay within ${GPS.far(spread())} of each other`], ['Position', `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`]); if (j >= 0) L.push(['Closest address', `${book.address(j)}, ${GPS.far(book.meters(x, y, P.x[j], P.y[j]))} away`]); if (m) L.push(['Mile marker', `${m.h.n}, ${m.mp.toFixed(2)}`]); }
    rows.replaceChildren(...L.flatMap(([a, b]) => [el('dt', '', a), el('dd', '', b)]));
    const good = p && !p.rough, pass = good && off; result = { pass, text: [`GPS CHECK: ${pass ? 'PASS' : good ? 'POSITION FOUND, BUT INTERNET WAS ON' : 'NO GOOD POSITION'}`, ...L.map(q => q.join(': '))].join('\n') };
    if (pass) tell('PASS: GPS works with no internet', `Good to about ${GPS.far(p.acc)}. Now check that the closest address is right.`, 'green'); else if (good) tell('Position found, but the internet is on', 'Turn on airplane mode, turn Wi-Fi off, then tap Start Over.', 'orange'); else if (p) tell(`Rough so far: about ${GPS.far(p.acc)}`, 'Not good enough to use. Stand in the open.', 'orange'); else tell('Looking for satellites...', 'With no internet this can take 2 to 4 minutes. Keep this screen on.', '');
    save.hidden = !p && sec < 240; if (!p && sec > 300) tell('FAIL: no position after 5 minutes', 'This tablet may have no GPS chip. My Location will not work on it without internet.', 'red');
  }
  save.onclick = async () => { save.disabled = true; try { const pr = await ATLAS.profile(); await ATLAS.save({ app: 'GPS check', by: who, text: `${result.text}\nTablet: ${[pr.id, pr.device].filter(Boolean).join(', ')}` }); say('Saved. It goes to the company Drive on Wi-Fi.'); } catch (err) { save.disabled = false; say('NOT saved. Tap it again.'); console.error(err); } };
  card([head('GPS Check', 'Do this once on every tablet'), part('Before you start', el('ol', 'order gpssteps')), part('Result', say1, rows), save, again]); $('card').querySelector('.gpssteps').append(...['Go outside, away from the building.', 'Turn on airplane mode. Make sure Wi-Fi is off too.', 'Wait until this says PASS.'].map(t => el('li', '', t)));
  const watch = navigator.geolocation && navigator.geolocation.watchPosition(q => { const c = q.coords; if (!stop) return; all.push({ lat: c.latitude, lng: c.longitude, acc: c.accuracy || 1e5, rough: !(c.accuracy <= GPS.ROUGH), took: all.length ? all[0].took : Date.now() - t0 }); draw(); }, e => { if (e.code === 1 && stop) { end(); tell('Location is not allowed', 'Allow Location for ATLAS 46 in this tablet\'s Settings, then Start Over.', 'red'); } }, { enableHighAccuracy: true, maximumAge: 0 });
  stop = () => { if (watch != null) navigator.geolocation.clearWatch(watch); }; clock = setInterval(() => { if (!document.contains(say1) || $('card').hidden) return end(); draw(); }, 1000); draw();
}
