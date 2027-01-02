/* Says plainly when there is no internet, on every tablet screen, and grays out whatever cannot work without it.
   A Wi-Fi symbol does not mean internet, so a tiny file is fetched to find out. Two misses in a row count as offline, so one slow answer never flashes the symbol.
   Anything that opens another website is grayed by itself. A button that needs internet for another reason gets the class "needsnet". */
'use strict';
self.SIGNAL = (() => {
  const NEEDS = '.needsnet, a[href^="http"], a[href^="intent:"]', KEY = 'atlas46-signal', root = document.documentElement, hear = [];
  let on = null, busy = false, marked = false, note = null, timer = 0;
  const kept = v => { try { if (v) sessionStorage.setItem(KEY, v); return sessionStorage.getItem(KEY); } catch { return null; } };
  const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  function say(text) { if (!note) { note = make('p', { id: 'netnote' }); note.setAttribute('role', 'status'); document.body.append(note); } note.textContent = text; note.hidden = false; clearTimeout(timer); timer = setTimeout(() => { note.hidden = true; }, 6000); }
  function show() {
    if (marked) return; marked = true;
    for (const at of document.querySelectorAll('#top2, header.bar, main > header:not(.bar)')) {
      const badge = make('button', { className: 'offmark', type: 'button', innerHTML: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.7M1.5 9.3a15 15 0 0 1 4.6-3M10 4.6A15 15 0 0 1 22.5 9.3M15.2 10.6A10 10 0 0 1 19 12.9"/><circle cx="12" cy="20" r=".9" fill="currentColor"/></svg>' }, make('span', { textContent: 'Offline' }));
      badge.setAttribute('aria-label', 'Offline. Using the data saved on this tablet.');
      badge.onclick = () => say('No internet. You are using the data saved on this tablet. Anything you enter is saved here and sends by itself when internet is back. Gray buttons need internet.');
      at.id === 'top2' ? at.insertBefore(badge, at.children[1] || null) : at.append(badge);
    }
  }
  function set(yes) {
    const was = on; on = yes; kept(yes ? 'on' : 'off'); root.classList.toggle('offline', !yes); if (!yes) show();
    if (was !== yes) { if (note) note.hidden = true; } hear.forEach(f => f(yes));
  }
  async function ask() { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 5000); try { const r = await fetch('ping.txt?t=' + Date.now(), { cache: 'no-store', signal: stop.signal }); return r.ok && (await r.text()).trim() === 'atlas46'; } catch { return false; } finally { clearTimeout(t); } }
  async function check() {
    if (navigator.onLine === false) return set(false); if (busy) return; busy = true;
    try { let yes = await ask(); if (!yes && on !== false && navigator.onLine !== false) { await new Promise(r => setTimeout(r, 1500)); yes = await ask(); } set(yes && navigator.onLine !== false); } finally { busy = false; }
  }
  if (self.top === self) {
    /* First in line for every tap, so a gray button never opens a dead page. */
    addEventListener('click', e => { if (on !== false || !e.target.closest) return; const b = e.target.closest(NEEDS); if (!b) return; e.preventDefault(); e.stopImmediatePropagation(); say('This needs internet. It works again when the tablet is connected.'); check(); }, true);
    if (navigator.onLine === false || kept() === 'off') set(false);
    addEventListener('online', check); addEventListener('offline', check); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); }); setInterval(() => { if (!document.hidden) check(); }, 30000); check();
  }
  return { check, watch: f => { hear.push(f); if (on !== null) f(on); }, get on() { return on; } };
})();
