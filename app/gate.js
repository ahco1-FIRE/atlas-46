/* The lock screen. Every ATLAS 46 page loads this right after sync.js. Nothing shows until this device is known to be turned on.
   Who is turned on is decided by the company list (receiver/Code.gs), not here. */
'use strict';
(() => {
  const LOCK = true; /* only the tests change this */
  /* The station helper opens this window with a mark on the end of the address, so Home Base knows it can use the helper's private windows. */
  if (location.hash === '#station-helper') try { sessionStorage.setItem('atlas46-helper', '1'); } catch { /* the links open the usual way */ }
  const page = document.documentElement, USED = 'atlas46-used', read = () => { try { return +localStorage.getItem(USED) || 0; } catch { return 0; } };
  let last = read(), wrote = 0, box = null, shown = '';
  const touched = () => { last = Date.now(); if (last - wrote > 20000) { wrote = last; try { localStorage.setItem(USED, last); } catch { /* still counted while this page is open */ } } };
  const open = () => { page.classList.remove('shut'); if (box) { box.remove(); box = null; shown = ''; } };
  const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const WORDS = {
    new: ['This device is not turned on', 'Type the one-time code you were given. Needs Wi-Fi, this one time only.'],
    off: ['ATLAS 46 is turned off on this device', 'Any notes that were not sent are still saved here. Talk to the officer who runs ATLAS 46.'],
    late: ['Connect to Wi-Fi', 'This device has not checked in for too long. Connect to the internet and it unlocks by itself. Nothing was lost.'],
  };
  function lock(state, pass) {
    page.classList.add('shut'); if (shown === state + pass) return; if (box) box.remove(); shown = state + pass;
    const [title, text] = WORDS[state], msg = make('p', { className: 'msg' }), again = make('button', { className: 'pick', type: 'button', textContent: 'Try now' });
    msg.setAttribute('role', 'status');
    again.onclick = async () => { again.disabled = true; msg.textContent = 'Checking'; await ATLAS.checkIn(true); again.disabled = false; msg.textContent = navigator.onLine ? 'Still locked.' : 'No internet yet.'; look(); };
    const input = make('input', { id: 'gatecode', autocomplete: 'off', spellcheck: false, placeholder: 'XXXX-XXXX-XXXX', required: true, maxLength: 20 }), go = make('button', { id: 'gatego', textContent: 'Turn on ATLAS 46' }); input.setAttribute('autocapitalize', 'characters');
    const form = make('form', {}, make('label', {}, 'One-time code', input), go);
    form.onsubmit = async e => { e.preventDefault(); go.disabled = true; msg.textContent = 'Checking the code'; try { await ATLAS.setup(input.value); location.reload(); } catch (err) { msg.textContent = err.why === 'net' ? 'No internet. Connect to Wi-Fi and try again.' : err.message; go.disabled = false; } };
    const code = make('details', {}, make('summary', { textContent: 'I have a new code' }), form);
    box = make('section', { id: 'gate' }, make('h1', { innerHTML: 'ATLAS <span>46</span>' }), make('h2', { textContent: title }), make('p', { textContent: text }), ...(state === 'new' ? [form] : [again]), msg, ...(pass ? [make('button', { id: 'oncall', className: 'pick', type: 'button', textContent: 'On a call: open for 12 hours', onclick: async () => { await ATLAS.onCall(); look(); } }), make('p', { className: 'hint', textContent: 'Works one time.' })] : []), ...(state === 'off' ? [code] : []));
    document.body.append(box);
  }
  /* Real use only. A tablet left open on a dash does not count as being in the middle of a call. */
  async function look() {
    if (!LOCK) return open();
    let a; try { a = await ATLAS.access(Date.now() - last); } catch { return open(); } /* a storage fault must never keep an officer out */
    if (a.state !== 'on') return lock(a.state, a.pass);
    /* A station computer has one screen. Everything else in ATLAS belongs to the officers' tablets. */
    if (await ATLAS.station() && !document.querySelector('#homebase,#pinpage,#adminpage,#claimpage')) return location.replace('homebase.html');
    open();
    const due = document.getElementById('due'); if (due) { due.hidden = a.left > 7; due.textContent = a.left > 1 ? `Connect to Wi-Fi within ${a.left} days` : 'Connect to Wi-Fi today'; }
  }
  look(); ['pointerdown', 'keydown'].forEach(k => addEventListener(k, () => { if (!box) touched(); }, true));
  setInterval(look, 30000); addEventListener('pageshow', look); document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = Math.max(last, read()); look(); } });
  if ('BroadcastChannel' in self) new BroadcastChannel('atlas46-sync').onmessage = look;
  self.ATLAS_GATE = look;
})();
