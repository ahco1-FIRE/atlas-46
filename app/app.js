'use strict';
const $ = id => document.getElementById(id);
const set = (id, state, text) => { $(id).dataset.state = state; $(id).querySelector('.value').textContent = text; };

/* Contour map behind the name. Drawn in code, so there is no picture to load. */
(function terrain() {
  let paths = '';
  for (let r = 1; r <= 13; r++) {
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const a = i / 72 * Math.PI * 2;
      const k = r * 62 * (1 + 0.13 * Math.sin(3 * a + 0.6) + 0.07 * Math.sin(5 * a + r * 0.22) + 0.05 * Math.cos(2 * a - r * 0.1));
      pts.push((780 + k * 1.15 * Math.cos(a)).toFixed(1) + ' ' + (260 + k * 0.85 * Math.sin(a)).toFixed(1));
    }
    paths += `<path d="M${pts.join('L')}Z" stroke-width="${r % 4 === 0 ? 2.6 : 1.2}"/>`;
  }
  $('terrain').innerHTML = `<svg viewBox="0 0 1000 1000" preserveAspectRatio="xMaxYMin slice" fill="none" stroke="#1e282f">${paths}</svg>`;
})();

/* Ask the offline engine to count what is really stored. Never claims ready on a guess. */
function checkSaved() {
  if (!('serviceWorker' in navigator)) return set('saved', 'bad', 'Cannot save on this browser');
  const sw = navigator.serviceWorker.controller;
  if (!sw) return;
  const ch = new MessageChannel();
  const timer = setTimeout(() => set('saved', 'bad', 'Check failed. Close and reopen.'), 6000);
  ch.port1.onmessage = e => {
    clearTimeout(timer);
    const { have, need, version } = e.data;
    $('version').textContent = 'Version ' + version;
    if (have === need) set('saved', 'good', `Ready with no signal (${have} of ${need} files saved)`);
    else set('saved', 'bad', `Not ready: ${have} of ${need} files saved. Connect to Wi-Fi.`);
  };
  sw.postMessage('CHECK', [ch.port2]);
}

/* Conditions needs internet, so its button is only there when there is some. A weather warning shows right on it. */
async function conditions(yes) {
  const b = $('conditions'); b.hidden = !yes; if (!yes) return;
  const w = await LIVE.warnings(), hot = !!(w && w.length); b.classList.toggle('hot', hot); b.querySelector('small').textContent = hot ? [...new Set(w.map(q => q.event))].slice(0, 3).join(', ') : 'Weather, rivers, traffic cameras';
}

/* The crew chat is Google Chat, so its button is only there with internet. The address alone opens nothing: Google asks who you are, and only people who were added get in.
   Android is told to use the Google Chat app, and the web page when the app is not there. An iPad does that by itself. */
function chat(yes) { $('gchat').hidden = !yes; }
if (/Android/i.test(navigator.userAgent)) { const b = $('gchat'), to = b.href; b.href = `intent://${to.slice(8)}#Intent;scheme=https;package=com.google.android.apps.dynamite;S.browser_fallback_url=${encodeURIComponent(to)};end`; b.removeAttribute('target'); }
$('gchat').addEventListener('click', e => { const b = $('gchat'); if (CHATNOTICE.seen()) return; e.preventDefault(); CHATNOTICE.show({ href: b.href, blank: b.target === '_blank', daily: true }); });

/* Claiming a call or passing it on needs the company list, so this button is only there with internet. Asked at most once every ten minutes. */
let askedCalls = 0;
async function officers(yes) {
  const b = $('officers'), now = Date.now(); if (!yes || !(await ATLAS.status()).tablet) { b.hidden = true; return; } b.hidden = false; if (now - askedCalls < 600000) return; askedCalls = now;
  const c = await ATLAS.calls(); if (!c.fresh) { askedCalls = 0; return; } const n = c.list.filter(x => x.waits).length; b.classList.toggle('wait', !!n); b.querySelector('small').textContent = n ? (n === 1 ? '1 call needs an officer' : n + ' calls need an officer') : 'Pass a call to another officer';
}

/* A Wi-Fi symbol does not mean internet, so fetch a tiny file to find out. */
let probing = false;
async function checkNet() {
  if (!navigator.onLine) { conditions(false); officers(false); chat(false); return set('net', 'off', 'Off. ATLAS 46 still works.'); }
  if (probing) return;
  probing = true;
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), 5000);
  try {
    const r = await fetch('ping.txt?t=' + Date.now(), { cache: 'no-store', signal: stop.signal });
    if (!r.ok || (await r.text()).trim() !== 'atlas46') throw 0;
    set('net', 'good', 'Connected'); conditions(true); chat(true); officers(true).catch(() => {});
  } catch { conditions(false); officers(false); chat(false); set('net', 'off', 'Off. ATLAS 46 still works.'); }
  finally { clearTimeout(t); probing = false; }
}

/* Moving to another ATLAS screen also hides this one. Do not swap versions in the middle of that. */
let leaving = false;
for (const id of ['sizeup', 'uploads', 'reports', 'quick', 'plans', 'preplans', 'boxes', 'conditions', 'officers', 'admin']) $(id).addEventListener('click', () => { leaving = true; });
addEventListener('pageshow', () => { leaving = false; });

if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  const hadController = !!sw.controller;
  sw.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const look = () => reg.update().catch(() => {});
    look();
    addEventListener('online', look);
    setInterval(look, 5 * 60 * 1000);
    /* Android can also check now and then while the app is closed. iPad cannot. */
    if (reg.periodicSync) reg.periodicSync.register('atlas46-update', { minInterval: 60 * 60 * 1000 }).catch(() => {});
    document.addEventListener('visibilitychange', () => {
      /* Swap to a new version only while the app is out of sight, never mid-use. */
      if (document.hidden) { if (reg.waiting && !leaving) reg.waiting.postMessage('ACTIVATE'); }
      else look();
    });
    /* If a new version finishes downloading while the app is already put away, use it then. */
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller && document.hidden && !leaving) w.postMessage('ACTIVATE'); });
    });
    const worker = reg.installing;
    if (worker && !hadController) worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant') set('saved', 'bad', 'Did not save. Connect to Wi-Fi and reopen.');
    });
  }).catch(() => { if (!sw.controller) set('saved', 'bad', 'Did not save. Connect to Wi-Fi and reopen.'); });
  sw.addEventListener('controllerchange', () => hadController ? location.reload() : checkSaved());
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
checkSaved(); checkNet();
addEventListener('online', checkNet); addEventListener('offline', checkNet);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkSaved(); checkNet(); } });
setInterval(() => { if (!document.hidden) checkNet(); }, 30000);
ATLAS.start(async () => {
  try {
    const s = await ATLAS.status();
    set('uploads', s.waiting ? 'wait' : 'good', s.waiting + (s.on && !s.tablet ? ' (not linked yet)' : ''));
  } catch { set('uploads', 'bad', 'Storage problem. Close and reopen.'); }
});

/* A report that was cut off before it joined the upload line (dead battery, app swiped away) is finished from here, so nobody has to open Field Notes again.
   Field Notes does the work, out of sight. Looking never creates or changes anything. */
(() => {
  const q = indexedDB.open('atlas46-reports', 1);
  q.onupgradeneeded = () => q.transaction.abort(); /* no reports have ever been made here */
  q.onerror = e => e.preventDefault();
  q.onsuccess = () => {
    const d = q.result, all = d.transaction('reports').objectStore('reports').getAll();
    all.onsuccess = () => { d.close(); if (!all.result.some(r => r.dirty)) return; const f = document.createElement('iframe'); f.src = 'reports.html'; f.hidden = true; document.body.append(f); setTimeout(() => f.remove(), 60000); };
  };
})();
