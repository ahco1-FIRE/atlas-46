/* The Admin page on a tablet or a station computer. Asks for an administrator's Admin password every time, and forgets it on leaving. */
'use strict';
(async () => {
  const $ = id => document.getElementById(id), say = t => { $('msg').textContent = t; }, st = await ATLAS.station(), home = () => { location.href = st ? 'homebase.html' : './'; }, make = (tag, props) => Object.assign(document.createElement(tag), props); $('back').onclick = home;
  let touched = Date.now(), key = null; for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { touched = Date.now(); }, true);
  setInterval(() => { if (Date.now() - touched > 120000) home(); }, 5000);
  const l = (await ATLAS.roster()).filter(m => /admin/i.test(m[3] || '')).map(m => `${m[0]} ${m[1]}`.trim());
  $('me').replaceChildren(...(l.length === 1 ? l : ['', ...l]).map(w => make('option', { value: w, textContent: w || 'Pick your name' }))); if (!l.length) say('Nobody is an administrator yet. Do that in Master Control.');
  const ask = async (more, words) => { if (!more) { say(words); return false; } say('Working'); try { draw(await ATLAS.desk('setup2', { ...more, ...key })); say(words || ''); return true; } catch (err) { say(err.why === 'net' ? 'This needs the internet. Try again.' : err.message); return false; } };
  function draw(a) {
    $('enter').hidden = true; $('inside').hidden = false; $('stationbox').hidden = !a.stations;
    if (a.stations) {
      $('stations').replaceChildren(...['1', '2'].map(s => { const b = make('button', { type: 'button', textContent: 'Station ' + s }); b.setAttribute('aria-pressed', a.tablet.toUpperCase() === 'STATION-' + s); b.onclick = async () => { if (await ask({ station: s }, `This computer is now Station ${s}.`)) { ATLAS.checkIn(true); } }; return b; }));
      $('where').textContent = ['1', '2'].map(s => { const x = a.stations[s]; return `Station ${s}: ${x ? (x.here ? 'this computer' : 'another computer') + (x.off ? ', turned off' : '') : 'no computer yet'}`; }).join('. ');
    }
    OFFICE($('office'), a.office, ask, false);
  }
  $('enter').onsubmit = async e => { e.preventDefault(); key = { me: $('me').value, pin: $('pin').value }; $('pin').value = ''; if (!await ask({})) key = null; };
})();
