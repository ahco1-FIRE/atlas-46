/* An officer sets or resets their own PIN. Works on a tablet and on a station computer. Needs the internet. */
'use strict';
(async () => {
  const $ = id => document.getElementById(id), say = t => { $('msg').textContent = t; }, home = async () => { location.href = await ATLAS.station() ? 'homebase.html' : 'reports.html'; };
  $('back').onclick = () => { if (history.length > 1) history.back(); else home(); };
  let touched = Date.now(); for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { touched = Date.now(); }, true);
  setInterval(async () => { if (Date.now() - touched > 180000 && await ATLAS.station()) home(); }, 10000); /* a shared screen never stays on this page */
  const l = (await ATLAS.roster()).filter(m => /^(y|act|capt)/i.test(m[3] || '')).map(m => `${m[0]} ${m[1]}`.trim()).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  $('me').replaceChildren(...['', ...l].map(w => Object.assign(document.createElement('option'), { value: w, textContent: w || 'Pick your name' })));
  const run = async (button, words, work) => { button.disabled = true; say(words); try { await work(); } catch (err) { say(err.why === 'net' ? 'This needs the internet. Try again.' : err.message); } finally { button.disabled = false; } };
  $('ask').onsubmit = e => { e.preventDefault(); run($('askgo'), 'Sending', async () => { await ATLAS.desk('pincode', { me: $('me').value }); $('set').hidden = false; $('askgo').textContent = 'Email me another code'; say('Sent. Look in your company email. The code works for 15 minutes.'); $('code').focus(); }); };
  $('set').onsubmit = e => { e.preventDefault(); if ($('one').value !== $('two').value) return say('The two PINs are not the same.'); run($('setgo'), 'Saving', async () => { await ATLAS.desk('pinset', { me: $('me').value, code: $('code').value, pin: $('one').value }); $('set').reset(); $('set').hidden = $('ask').hidden = true; say('Your PIN is set.'); }); };
})();
