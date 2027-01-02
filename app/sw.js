/* Built by tools/build.mjs. Do not edit app/sw.js by hand. */
'use strict';
const VERSION = '1.22.5';
const FILES = [
 [
  "admin.html",
  "sha256-myWzYDLdK0aWkaX+VOx0afsGX/kRXfhtX5Oab5BDGLg="
 ],
 [
  "admin.js",
  "sha256-S9PWKZuJAPPEvsYoEsakPJrAbr5db7OR57xMbujA0tU="
 ],
 [
  "app.css",
  "sha256-QY4W0O2QkF+7RD4IAXKUExPWELk6d1HEOzJMxo48fPE="
 ],
 [
  "app.js",
  "sha256-TJMLCspgrkbeIbhAgIa+hbss/hZLFsys2ILJsmfOtiY="
 ],
 [
  "atlas-map.js",
  "sha256-3xSUxo66H/3LAE0geclj3NdfDMj5EZ1/AEDAdAUF8fc="
 ],
 [
  "box-map.js",
  "sha256-tj21VswC5fgDJ2CYwGSeiHI34ga6m2kzXU+XSMV1PPw="
 ],
 [
  "boxes-page.js",
  "sha256-MnO9ctjieWYtdDSTZhvykDME01pGu8QdHgCJYRVTEYM="
 ],
 [
  "boxes.html",
  "sha256-Mw+eTGiXWhYn3wecv/tb8dsidUEsoKlyVaXeLFkf3H8="
 ],
 [
  "boxes.js",
  "sha256-Wr7V2STw4VOWOcFBBJJUY1gDl28UCQ7FvopZoyTLrOA="
 ],
 [
  "callreport.js",
  "sha256-sRqsgsGbhIolrXk67fK3LxTOh5kD67OphTNYtX8tcXA="
 ],
 [
  "chatnotice.js",
  "sha256-B54hiseQyoXhx1YFnW9aqCQ3LnQZUcrxFfvt9v9KOIQ="
 ],
 [
  "claim.css",
  "sha256-gfAgjkBatVRpUpyyemeillqeZYvU4e2Y8zbcYcRjJdE="
 ],
 [
  "claim.html",
  "sha256-9si8mQomLLsQ21wU9TF86Kx7StWH9vxuay7Ss1RHavw="
 ],
 [
  "claim.js",
  "sha256-1l3iSRutynnAl9rufE0LX301xInfGHt8L/FYepVuV0s="
 ],
 [
  "conditions.html",
  "sha256-M5mPGp5YuTEjJ78hKpGfJLrK30u6w0rtpLQJ/WXO/c0="
 ],
 [
  "conditions.js",
  "sha256-yTR4SZvphdXaKnhZ2LmEsr+029t8I8iPlKs3GDGBGXI="
 ],
 [
  "fonts/barlow-condensed-latin-600-normal.woff2",
  "sha256-GasK+E6IKHphHLdjNqAd4SOsZr7dnSWnOxEUix10moI="
 ],
 [
  "fonts/barlow-condensed-latin-700-normal.woff2",
  "sha256-goNa/dskneUfGQGt7ExqwQVKKIB1WA36ss+h6gHkoxw="
 ],
 [
  "fonts/barlow-latin-500-normal.woff2",
  "sha256-AEKFctxWs/GCY9nDME7PdWCqiphVnubpRYHlZVmtdgM="
 ],
 [
  "fonts/barlow-latin-600-normal.woff2",
  "sha256-Gxd29/+xNHAK3qgCruPAsB4f1zFKf2qO3xhX20RbQ7M="
 ],
 [
  "gate.js",
  "sha256-hVen6uDR17YUBB7aiOxcJnX0qUa8Cl9FLPdE9Dcoy6E="
 ],
 [
  "gps.js",
  "sha256-+vruq6WyzBz/2ewRKy8Z6zURKcIJWqYQ/WvcNQVUnCc="
 ],
 [
  "homebase.css",
  "sha256-/lhVYhH9MYWNwQFPOha+j5njAE1R1X+yCEuclXRzwfQ="
 ],
 [
  "homebase.html",
  "sha256-pvD1teEoMbaQfEaA6y8VsTk0y786owSHohQTyufhqIY="
 ],
 [
  "homebase.js",
  "sha256-1kcLFRlWOfplijBOAs7Le4oeAp6GUYU85tFvFKmo3OE="
 ],
 [
  "hose.js",
  "sha256-Vqg4HRZlgzFY479pCJlOJpVMZ8M8CdnEYz+EZOIs2Sc="
 ],
 [
  "icons.js",
  "sha256-vySS/sQwycRaR0xOdLu4UA5LDlKrMxlCJHuH1BaZxY4="
 ],
 [
  "icons/apple-touch-icon.png",
  "sha256-YXu6A2SGAqq0L7c39AT4fXXX2isGsIlBkaAuC8mBcEQ="
 ],
 [
  "icons/division-of-fire.png",
  "sha256-oh6YBvuSMiJLt26XcR1RPoKanbHLj6bHE94eGYztmBM="
 ],
 [
  "icons/icon-192.png",
  "sha256-x5uGGNjBUPVMM0kBjvuuvntOxOgw2V3J5gKhveFD5aM="
 ],
 [
  "icons/icon-512.png",
  "sha256-uJMDdLryD8a3O76HZ908foLorBhhYf6pK20hV8/noyw="
 ],
 [
  "icons/icon-maskable-512.png",
  "sha256-96DgB2xOgo5/9PAQAQuOANJlu4kbB0WM61lifmkG3Ao="
 ],
 [
  "./",
  "sha256-EvNuwVVcDubstENb6LhMeYNhgZTwddkkgmf77bVFSeE="
 ],
 [
  "jspdf.js",
  "sha256-l8/xU8l2XyW1uvtpOPMyOfuY8yEXWeGqVv+aUYbIFkk="
 ],
 [
  "live.js",
  "sha256-kdccYQqLP4XC+RFjNsZcT+CifjYd80CmOnppNTGgcPo="
 ],
 [
  "manifest.webmanifest",
  "sha256-+sie3qU9z3rOiqwMiDIK2XKFkfR6SsfKzcuHYDnjsBM="
 ],
 [
  "neris.js",
  "sha256-hN7bNbHqO9H62vUUeWdX0td7WkG+LViK1us7JixwqTY="
 ],
 [
  "office.js",
  "sha256-g1TVZr7rngPmE9K8lyQhaH367ovBK9EWhw4Flji1foA="
 ],
 [
  "pages.js",
  "sha256-iWdecuw6IHsGxI4JqJhqaMn6SXY+28Sn4Q7bh3SbErs="
 ],
 [
  "pdf-lib.js",
  "sha256-J4Yn86Xj76led6tWXxCDHTzbnLthfvg4jW/0v5YtSIc="
 ],
 [
  "pin.html",
  "sha256-JakbMO5l7FZicFY1b+0mq7Rsd7gquPDLplFvHrVKDHs="
 ],
 [
  "pin.js",
  "sha256-PmotZEkKnvEBpKoBgAgFpuPflRFN6ZiyELTBiVlAwdo="
 ],
 [
  "plans-box.js",
  "sha256-OYQx3+0TUa3h2hfXg0YcrVXFkTY4yyA9ArHCK7StJ3M="
 ],
 [
  "plans-core.js",
  "sha256-kbuWtTOJpjNdBKumgq+Xq81tIjZ2rYFXf1sLqyMVd/I="
 ],
 [
  "plans-gps.js",
  "sha256-m64J6MpZpZ8nw/QEPnTuD2emizsNYC0iL7D2Zq35kwY="
 ],
 [
  "plans-hazmat.js",
  "sha256-N4NPiCCYuGXN6SRyauaF7vAxEDTPIxMnPoTBs5NQrYE="
 ],
 [
  "plans-hose.js",
  "sha256-nv/s+Umbqe6NrGmeyjNLwarv78l8UjSgtH3n1C6/qIc="
 ],
 [
  "plans-lines.js",
  "sha256-AM9OuNNhNuQNI0XLN/l2OFH4bztt5Ofv7+4UaDUtpwk="
 ],
 [
  "plans-map.js",
  "sha256-Ff1crIIeqLeMiKr/eRq9EOIc6X7mmOeqjg/l9+pmi7c="
 ],
 [
  "plans-near.js",
  "sha256-x9YZ+qF9x7UsMqXcXETH3eCJ08iw6GdKbSfD8YKoRVg="
 ],
 [
  "plans-open.js",
  "sha256-UlRf3jm6EhX1ukoA7Jz4A+3wHKtd/rTVpXeO3RV55uM="
 ],
 [
  "plans-road.js",
  "sha256-9azmpD49M8+KUbkgovPExPB9ywk38O/wrTWv6eN0yaU="
 ],
 [
  "plans-walk.js",
  "sha256-v3jq42eoS5tj33lZSUiA236i2jNOAgh3fhr7Bvtiu9g="
 ],
 [
  "plans.css",
  "sha256-FkT8ZbtT0F0FiDr3BYayH29QSXiDHeNsg05UL3+2Ze8="
 ],
 [
  "plans.html",
  "sha256-79Tabg6+NOSs9smLTyqDJKTEgaYblv7UFfkjl7dgbLY="
 ],
 [
  "plans.js",
  "sha256-q4HyokMBA+GCbetpd3kJ0SqDu+lnU2WVOJESANb9ztc="
 ],
 [
  "preplans.html",
  "sha256-MUkLc3yD+akmtMxRoh7ZYeezsGK89dF52SsSbUHVqiw="
 ],
 [
  "preplans.js",
  "sha256-Rc3T//41DKmpyXqe4jRUsm8+VaHcF6HcZUF0pdEvcNo="
 ],
 [
  "printcheck.js",
  "sha256-Ehlk/jS1RkdbEHdpb398/lxTG5Qnf9a6rqpVmWiMCu4="
 ],
 [
  "questions.js",
  "sha256-6joFOyPBaLSYdPX9JM3qYz700nL3A1Q4sFpUX4+PjMI="
 ],
 [
  "reports.html",
  "sha256-/SydT9zRfxEGQ7/WbhjiPTO/iF15ZYEQ1O7SC24tvAo="
 ],
 [
  "reports.js",
  "sha256-+ejmqIL0AKfetqmQDA4GIh2fgHWXkO8OPJ8mQ42mzlA="
 ],
 [
  "route.js",
  "sha256-T7yCBnnri8vHbLKtGL9rxkui2Y28EAXgQW4tgEtEpvw="
 ],
 [
  "runno.js",
  "sha256-SYpIPxF+aMsQN3AH0+E/cumqSChDhlxtiCbARBnG96s="
 ],
 [
  "signal.js",
  "sha256-eKx7vaqEKKvb+DNzKkRjm/DRrf7dFzIMioKslsbVb8E="
 ],
 [
  "sizeup.html",
  "sha256-05eUzSz+0ZkFmh4vmBZl+G46ivixea4p3IQHLFsHNUU="
 ],
 [
  "sizeup.js",
  "sha256-suiBtu8XbeDplI48GjhONLJc1cVrGUQx81CB/5rizFY="
 ],
 [
  "sync.js",
  "sha256-RtOjzN1owK2opIqxThGlG7c5KQ+GcFakqAeAuU8zQFA="
 ],
 [
  "topo.js",
  "sha256-fpGUJemNDzn224c6OqbM3jvXodjx+NiykEzcz19t/cY="
 ],
 [
  "uploads.html",
  "sha256-KCUICycYEC64yc5fDg66/jkAEKChsDE7j+OdpMGSPUE="
 ],
 [
  "uploads.js",
  "sha256-mVAWml2o+JswdYDXKsWBCxBXio4p7liPK57lTcTipuo="
 ],
 [
  "viewer.js",
  "sha256-ESm+U8CJukTjyjhXhG2/qlAnDnfqs5KxOTSY53uKkQE="
 ],
 [
  "walk.html",
  "sha256-6C72sf4hiL3ZwQiXowLjktG1I25SM0jQb2EBLbeevvA="
 ],
 [
  "walk.js",
  "sha256-TDRLd56TZe9kDeiq1TFBUhKKFxJoNYoXSNE4eeCmi1I="
 ],
 [
  "walkdb.js",
  "sha256-bjg6iVxslNYiA3R2vO1WDEMvoht0ce6q2IACtwQfrco="
 ]
];
const PREFIX = 'atlas46-shell-';
const CACHE = PREFIX + '1.22.5-ad2723db';
const url = p => new URL(p, self.registration.scope).href;

/* Every file is checked against its fingerprint. A partial or mixed download is thrown away
   and the tablet keeps the version it already has. */
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  try { await c.addAll(FILES.map(([p, integrity]) => new Request(url(p), { cache: 'reload', integrity }))); }
  catch (err) { await caches.delete(CACHE); throw err; }
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  if (u.pathname.endsWith('/ping.txt')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const home = r.mode === 'navigate' && [url('./'), url('index.html')].includes(u.origin + u.pathname);
    const hit = home ? await c.match(url('./')) : await c.match(r, { ignoreSearch: true });
    return hit || fetch(r);
  })());
});

self.addEventListener('message', e => {
  if (e.data === 'ACTIVATE') self.skipWaiting();
  if (e.data === 'CHECK') e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const found = await Promise.all(FILES.map(([p]) => c.match(url(p))));
    e.ports[0].postMessage({ have: found.filter(Boolean).length, need: FILES.length, version: VERSION });
  })());
});

self.addEventListener('periodicsync', e => { if (e.tag === 'atlas46-update') e.waitUntil(self.registration.update().catch(() => {})); });

/* Upload in the background when the connection returns, even with the app closed (Android only).
   Failing on purpose tells Android to try again later. */
self.addEventListener('sync', e => {
  if (e.tag === 'atlas46-upload') e.waitUntil(ATLAS.upload().then(why => { if (why === 'net' || why === 'server') throw new Error(why); }));
});

/* ---- app/sync.js, copied in by the build ---- */
/* ATLAS Sync: the shared save-and-upload engine. Used by every ATLAS 46 app AND by the offline worker
   (tools/build.mjs copies this file into sw.js), so keep it free of page code.

   In an app:   await ATLAS.save({ app: 'Field Notes', by: 'Lt. Smith', text: '...', files: [photoFile] })
   An entry leaves the tablet only after the company Drive reads its copy back and the fingerprints match. */
self.ATLAS = (() => {
  /* The address is not a secret. Uploading needs a key that each tablet gets once, during setup. Never put a key here. */
  const RECEIVER = 'https://script.google.com/macros/s/AKfycbyxCLT9GQWoffksBDg47PFr9VGLM_2bUqnmmAKIm9bPscqQCjiQrKQu76RdMNCaV3CBcA/exec';
  const MAX_FILE = 30 * 1024 * 1024;
  const channel = 'BroadcastChannel' in self ? new BroadcastChannel('atlas46-sync') : null;
  const listeners = new Set();
  const tell = () => { listeners.forEach(f => f()); if (channel) channel.postMessage(1); };
  if (channel) channel.onmessage = () => listeners.forEach(f => f());

  /* ---- storage on the tablet ---- */
  let opening;
  const open = () => opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('atlas46-sync', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('entries', { keyPath: 'id' });
      r.result.createObjectStore('files', { keyPath: 'key' });
      r.result.createObjectStore('config');
    };
    r.onsuccess = () => { r.result.onclose = () => { opening = null; }; ok(r.result); };
    r.onerror = () => { opening = null; no(r.error); };
  });
  /* 'strict' waits until the data is really on the storage chip, so a dead battery cannot lose it. */
  async function tx(stores, mode, work) {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction(stores, mode, { durability: 'strict' });
      const out = work(t);
      t.oncomplete = () => ok(out && 'result' in out ? out.result : undefined);
      t.onerror = t.onabort = () => no(t.error || new Error('Storage failed'));
    });
  }
  const getConfig = k => tx('config', 'readonly', t => t.objectStore('config').get(k));
  const setConfig = (k, v) => tx('config', 'readwrite', t => { t.objectStore('config').put(v, k); });
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const sha = async b => hex(await crypto.subtle.digest('SHA-256', b));
  const base64 = buf => {
    const b = new Uint8Array(buf); let s = '';
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
    return btoa(s);
  };
  const two = n => String(n).padStart(2, '0');

  async function save({ app, by = '', text = '', files = [] }) {
    const now = new Date(), id = crypto.randomUUID();
    const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
    const stem = `${day} ${two(now.getHours())}${two(now.getMinutes())} ${app} ${id.slice(0, 8)}`;
    const parts = [];
    let n = 0;
    for (const f of files) {
      if (f.size > MAX_FILE) throw new Error('That file is too large. The limit is 30 MB.');
      const ext = (/\.([a-z0-9]{1,5})$/i.exec(f.name || '') || [, (f.type || '').split('/')[1] || 'bin'])[1].toLowerCase();
      parts.push({ name: `${stem} photo ${++n}.${ext}`, mime: f.type || 'application/octet-stream', bytes: await f.arrayBuffer() });
    }
    const note = `ATLAS 46: ${app}\r\nWritten: ${now.toLocaleString('en-US')}\r\nWritten by: ${by || 'not given'}\r\nPhotos: ${n}\r\nEntry number: ${id}\r\n\r\n${text}\r\n`;
    /* The note goes last, so a note in Drive means its photos are already there. */
    parts.push({ name: `${stem}.txt`, mime: 'text/plain', bytes: new TextEncoder().encode(note).buffer });
    return queue({ id, app, by, title: text.slice(0, 80), files: parts });
  }

  /* Put files in the waiting list. Using the same id again replaces what is still waiting, so only the newest copy is sent.
     folder: { id, name } files them in a folder of their own and keeps its name up to date. replace: true overwrites the file in Drive.
     mail: an address to email that folder's report to. log: facts for this folder's line in the report log. */
  async function queue({ id, app, by = '', title = '', files = [], folder = null, replace = false, mail = '', reply = '', log = null, pin = null, attend = null, sum = '', quick = false, at = [], copies = false }) {
    const rev = crypto.randomUUID(), list = [];
    for (let i = 0; i < files.length; i++) list.push({ key: `${id}/${rev}/${i}`, name: files[i].name, mime: files[i].mime, sha: await sha(files[i].bytes), sent: false });
    await tx(['entries', 'files'], 'readwrite', t => {
      const entries = t.objectStore('entries'), bytes = t.objectStore('files'), old = entries.get(id);
      old.onsuccess = () => {
        if (old.result) old.result.files.forEach(f => bytes.delete(f.key));
        entries.put({ id, rev, app, by, title, created: Date.now(), folder, replace, mail, reply, log, pin, attend, sum, quick, at, copies, files: list });
        list.forEach((f, i) => bytes.put({ key: f.key, bytes: files[i].bytes }));
      };
    });
    tell();
    askAndroid();
    upload();
    return id;
  }

  /* Take everything about one folder out of the waiting list, because its report was made private. Says which entries were still waiting and whether one may be on its way out right now. */
  async function forget(place) {
    const gone = [];
    await tx(['entries', 'files'], 'readwrite', t => { const e = t.objectStore('entries'), q = e.getAll(); q.onsuccess = () => q.result.filter(x => x.folder && x.folder.id === place).forEach(x => { gone.push(x.id); x.files.forEach(f => t.objectStore('files').delete(f.key)); e.delete(x.id); }); });
    await tx('config', 'readwrite', t => t.objectStore('config').delete('sent ' + place));
    tell(); return { gone, sending };
  }

  /* Android can finish an upload even if the app was closed. iPad cannot, and there this does nothing. */
  async function askAndroid() {
    try { const r = self.registration || await navigator.serviceWorker.ready; if (r.sync) await r.sync.register('atlas46-upload'); } catch { /* the app uploads by itself when open */ }
  }

  /* ---- talking to the company Drive ---- */
  async function call(body) {
    if (!RECEIVER) throw Object.assign(new Error('Uploads are not turned on yet.'), { why: 'off' });
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 120000);
    let answer;
    try {
      /* Plain text on purpose: anything else makes the browser ask Google a question that Google does not answer. */
      const r = await fetch(RECEIVER, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: stop.signal, credentials: 'omit' });
      answer = await r.json(); /* A Wi-Fi sign-in page is not JSON, so it can never count as "arrived". */
    } catch { throw Object.assign(new Error('No connection to the company Drive.'), { why: 'net' }); }
    finally { clearTimeout(timer); }
    if (!answer || answer.ok !== true) throw Object.assign(new Error((answer && answer.message) || 'The company Drive refused it.'), { why: (answer && answer.why) || 'server', off: !!(answer && answer.off), lost: !!(answer && answer.lost), gone: !!(answer && answer.gone) });
    return answer;
  }

  /* Activate this device with a one-time code from Master Control. The code already says which device this is and who has it. */
  async function setup(code) {
    const a = await call({ do: 'setup', code: code.toUpperCase().replace(/[^A-Z0-9]/g, '') });
    await setConfig('link', { key: a.key, tablet: a.tablet });
    await setConfig('access', { seen: Date.now(), days: a.days, person: a.person });
    await setConfig('plansTried', null); await setConfig('rosterTried', null);
    await setConfig('problem', null);
    tell();
    askAndroid();
    upload();
    return a.tablet;
  }

  /* ---- who may use ATLAS 46. The company list decides. This device only remembers what it was told last, so it works with no internet.
     access: { seen: last time the list said yes, days: how long that is good for, person, no: { time, lost, gone } once the list said no, shut: true once it has locked } ---- */
  const HOUR = 36e5, IDLE = HOUR / 2, LONGEST = 12 * HOUR;
  async function access(idle = Infinity) {
    const [link, a] = await Promise.all([getConfig('link'), getConfig('access')]), now = Date.now();
    if (!link) return { state: 'new' };
    if (!a) { await setConfig('access', { seen: now, days: 30 }); return { state: 'on', left: 30 }; } /* linked before access control existed */
    const ends = a.seen + a.days * 24 * HOUR, since = a.no ? a.no.time : now > ends ? ends : 0, left = Math.max(0, Math.ceil((ends - now) / 24 / HOUR));
    if (!since) return { state: 'on', left, person: a.person };
    const state = a.no ? (a.no.gone ? 'new' : 'off') : 'late';
    /* Never in the middle of a call: wait until nobody has touched it for half an hour, but never longer than 12 hours. A lost device does not wait, and neither does a computer in a firehouse. */
    if (!a.shut && !(a.no && (a.no.lost || /^STATION-[12]$/i.test(link.tablet || ''))) && idle < IDLE && now - since < LONGEST) return { state: 'on', left, person: a.person, soon: state };
    if (!a.shut) await shut(state !== 'late');
    if (state === 'late' && a.pass && now - a.pass < LONGEST) return { state: 'on', left: 0, person: a.person };
    return { state, pass: state === 'late' && !a.pass };
  }
  /* Someone grabbed a tablet that sat in a drawer for a month, on a call with no signal. It opens for 12 hours, once, until it checks in. */
  const onCall = async () => { await setConfig('access', { ...(await getConfig('access')), pass: Date.now() }); tell(); };
  /* Lock. If the list said no, the company's names, map and preplans are erased. Notes and photos made here are kept, locked, and go out if it is turned back on. */
  async function shut(erase) {
    if (erase) { await planTx('readwrite', s => { s.clear(); }); for (const [k, v] of [['roster', []], ['calls', null], ['plans', null], ['pins', []], ['myPins', []], ['plansTried', null], ['rosterTried', null]]) await setConfig(k, v); }
    await setConfig('access', { ...(await getConfig('access')), shut: true }); tell();
  }
  const refusal = async err => { const a = (await getConfig('access')) || { seen: Date.now(), days: 30 }; await setConfig('access', { ...a, no: { time: a.no ? a.no.time : Date.now(), lost: err.lost, gone: err.gone } }); tell(); };
  let checked = 0;
  async function checkIn(now) {
    const link = await getConfig('link'); if (!link || self.navigator.onLine === false || (!now && Date.now() - checked < 60000)) return;
    checked = Date.now();
    try {
      const me = await profile(), a = await call({ do: 'hello', key: link.key, id: me.id, device: me.device || '', version: me.version || '' }), old = (await getConfig('access')) || {};
      await setConfig('access', { seen: Date.now(), days: a.days, person: a.person }); if (a.printers) await setConfig('printers', a.printers); if (a.tablet && a.tablet !== link.tablet) await setConfig('link', { ...link, tablet: a.tablet }); /* a station computer can be moved from Master Control */ if (old.no || old.shut) { await setConfig('problem', null); upload(); } tell();
    } catch (err) { if (err.why === 'key') await refusal(err); else checked = 0; } /* no signal or a Google problem never locks anything */
  }

  /* Give this tablet a new name. Its Drive folder and its lines in the report log follow. The ID never changes. */
  async function rename(tablet) {
    const link = await getConfig('link'); if (!link) throw new Error('Link this tablet first.');
    const me = await profile(), a = await call({ do: 'rename', key: link.key, tablet, id: me.id });
    await setConfig('link', { ...link, tablet: a.tablet }); tell(); upload(); return a.tablet;
  }

  /* Proof of delivery for each report, by report ID: { report: time, mails: [{ to, time }] } */
  async function receipts() {
    const range = IDBKeyRange.bound('sent ', 'sent!'), [keys, all] = await Promise.all([tx('config', 'readonly', t => t.objectStore('config').getAllKeys(range)), tx('config', 'readonly', t => t.objectStore('config').getAll(range))]);
    return new Map(keys.map((k, n) => [k.slice(5), all[n]]));
  }

  /* A newer Submit takes the place of one still waiting here, so the same notes never go out twice. */
  const dropMail = (place, mail) => tx('entries', 'readwrite', t => { const s = t.objectStore('entries'), q = s.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return; if (c.value.mail === mail && c.value.folder && c.value.folder.id === place) c.delete(); c.continue(); }; return q; });
  /* Papers sent to a station are asked about until they came out of the printer. True when something changed. */
  async function printCheck(place) {
    const link = await getConfig('link'), v = await getConfig('sent ' + place), hangs = m => Object.keys(m.paper || {}).filter(at => /^(waiting|asleep)$/.test(m.paper[at])), open = (v && v.mails || []).filter(m => m.id && Date.now() - m.time < 6 * 36e5).flatMap(m => hangs(m).map(at => m.id + ':' + at)); if (!link || !open.length || self.navigator.onLine === false) return false;
    let said; try { said = (await call({ do: 'printcheck', key: link.key, ids: open.slice(-10) })).said || {}; } catch { return false; }
    const now = await getConfig('sent ' + place); let turned = false; for (const m of now && now.mails || []) for (const at of hangs(m)) { const w = said[m.id + ':' + at]; if (w && w !== m.paper[at]) { m.paper[at] = w; turned = true; } }
    if (turned) { await setConfig('sent ' + place, now); tell(); } return turned;
  }
  const printers = async () => (await getConfig('printers')) || {};

  async function sendAll() {
    const link = await getConfig('link');
    if (!link) return 'setup';
    const list = (await tx('entries', 'readonly', t => t.objectStore('entries').getAll())) .sort((a, b) => !!a.mail - !!b.mail || a.created - b.created); /* emails last, after the reports they carry */
    let problem = null;
    const stuck = new Set(); /* If part of a report did not arrive, do not email that report yet. */
    /* A newer copy may have been saved while this one was going out. Only touch the list if it is still the same copy. */
    const ifSame = (entry, work) => tx(['entries', 'files', 'config'], 'readwrite', t => {
      const now = t.objectStore('entries').get(entry.id);
      now.onsuccess = () => { if (now.result && now.result.rev === entry.rev) work(t); };
    });
    for (const entry of list) {
      const place = entry.folder && entry.folder.id;
      try {
        if (entry.mail) {
          if (stuck.has(place)) continue;
          const a = await call({ do: 'mail', key: link.key, id: entry.id, folder: entry.folder, to: entry.mail, by: entry.by, reply: entry.reply, sum: entry.sum, quick: !!entry.quick, at: entry.at || [], copies: !!entry.copies }); entry.how = a.how || ''; entry.paper = a.paper || {}; entry.told = a.told || null;
        }
        let old = false;
        for (const f of entry.files) {
          if (f.sent) continue;
          const row = await tx('files', 'readonly', t => t.objectStore('files').get(f.key));
          if (!row) { old = true; break; } /* replaced by a newer copy, which goes out on the next round */
          const a = await call({ do: 'put', key: link.key, id: entry.id, name: f.name, mime: f.mime, sha: f.sha, folder: entry.folder, replace: entry.replace, data: base64(row.bytes) });
          if (a.sha !== f.sha) throw Object.assign(new Error('The copy in Drive did not match. Trying again.'), { why: 'server' });
          f.sent = true;
          await ifSame(entry, t => { t.objectStore('entries').put(entry); });
        }
        if (old) continue;
        if (entry.log) await call({ do: 'log', key: link.key, folder: entry.folder, report: entry.log }); /* a line in the company's report log, after the report itself is safe */
        if (entry.pin) await call({ do: 'pin', key: link.key, id: entry.id, pin: entry.pin }); /* a new pin for everyone's map, after its photo is safe */
        if (entry.attend) await call({ do: 'attend', key: link.key, id: entry.id, attend: entry.attend }); /* a station's attendance for one call */
        await ifSame(entry, t => {
          t.objectStore('entries').delete(entry.id);
          entry.files.forEach(f => t.objectStore('files').delete(f.key));
          const c = t.objectStore('config'), now = Date.now(); c.put({ time: now, name: entry.title }, 'last');
          /* The receipt: written only here, after Drive read its copy back and it matched, or after Google took the email. */
          if (place) { const q = c.get('sent ' + place); q.onsuccess = () => { const v = q.result || { mails: [] }; if (entry.mail) v.mails = [...v.mails, { id: entry.id, sum: entry.sum || '', to: entry.mail, time: now, how: entry.how || '', paper: entry.paper || {}, told: entry.told || null }].slice(-20); else if (entry.log) v.report = now; c.put(v, 'sent ' + place); }; }
        });
        tell();
      } catch (err) {
        problem = { why: err.why || 'server', message: err.message };
        stuck.add(place);
        if (problem.why !== 'server') break; /* One bad entry must not hold up the rest. No signal stops everything. */
      }
    }
    await setConfig('problem', problem);
    tell();
    return problem && problem.why;
  }

  /* The lock keeps the app and the background worker from sending the same thing twice. */
  let sending = false;
  async function upload() {
    if (!RECEIVER) return 'off';
    if (self.navigator.onLine === false) return 'net';
    try {
      return await navigator.locks.request('atlas46-upload', { ifAvailable: true }, async lock => {
        if (!lock) return 'busy';
        sending = true; tell();
        try {
          let why, more;
          /* Go round again for anything saved while the last batch was going out. */
          do { const before = (await status()).list.map(x => x.rev); why = await sendAll(); more = (await status()).list.some(x => !before.includes(x.rev)); } while (!why && more);
          if (!why) { await getRoster(); if (!await station()) { await sendProfile(); getPlans().catch(() => {}); } }
          return why;
        } finally { sending = false; tell(); }
      });
    } catch { return 'server'; }
  }

  /* The active member list. It comes only from the locked company Drive, only to a linked tablet, and is kept here for use with no internet.
     It is never in the app's public files. A tablet that was turned off loses its copy the next time it asks. */
  async function getRoster() {
    const link = await getConfig('link'), tried = await getConfig('rosterTried');
    if (!link || (tried && tried.key === link.key && tried.v === 2 && Math.abs(Date.now() - tried.time) < 36e5)) return;
    try {
      const a = await call({ do: 'roster', key: link.key, mail: true });
      if (Array.isArray(a.list)) await setConfig('roster', a.list);
    } catch (err) {
      if (err.why === 'net') return; /* keep the copy we have and ask again next time */
      if (err.why === 'key') return refusal(err); /* what is erased, and when, is decided in one place: access() */
    }
    await setConfig('rosterTried', { key: link.key, time: Date.now(), v: 2 });
    tell();
  }
  /* ---- a shared computer in a firehouse is named STATION-1 or STATION-2. The name on its one-time code is all that makes it one. It gets no maps, preplans or email addresses. ---- */
  const station = async () => { const link = await getConfig('link'), m = link && /^STATION-([12])$/i.exec(link.tablet || ''); return m ? m[1] : ''; };
  /* The last two weeks of calls. With no internet, the last list that arrived. */
  async function calls() {
    const link = await getConfig('link'); let fresh = false, jobs = [], prints = [];
    if (link && self.navigator.onLine !== false) try { const last = await getConfig('calls'), a = await call({ do: 'calls', key: link.key, rev: last && last.rev || '' }); if (!a.same) await setConfig('calls', { rev: (a.jobs || []).length || (a.prints || []).length ? '' : a.rev || '', /* asked again in full until everything has printed */ list: a.calls, last: a.last, board: a.board || [], printers: a.printers, time: Date.now() }); jobs = a.jobs || []; prints = a.prints || []; fresh = true; } catch (err) { if (err.why === 'key') await refusal(err); }
    return { list: [], ...(await getConfig('calls')), fresh, jobs, prints };
  }
  const desk = async (what, q) => { const link = await getConfig('link'); return call({ ...q, do: what, key: link && link.key }); }; /* officer, finish, printed, sign, pincode, pinset */
  const roster = async () => (await getConfig('roster')) || [];

  /* ---- the preplan directory: maps, hydrants, Knox boxes, box cards. It comes only from the locked company Drive, only to a linked tablet, and is kept here for use with no internet.
     One file at a time, each checked against its fingerprint, so a dropped signal costs one file at most. A tablet that was turned off loses all of it the next time it asks. ---- */
  let planStore;
  const planDb = () => planStore ||= new Promise((ok, no) => { const r = indexedDB.open('atlas46-plans', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'name' }); r.onsuccess = () => { r.result.onclose = () => { planStore = null; }; ok(r.result); }; r.onerror = () => { planStore = null; no(r.error); }; });
  const planTx = async (mode, work) => { const db = await planDb(); return new Promise((ok, no) => { const t = db.transaction('files', mode), out = work(t.objectStore('files')); t.oncomplete = () => ok(out && out.result); t.onerror = t.onabort = () => no(t.error || new Error('Storage failed')); }); };
  /* A small copy of a pin's photo, for the card. The full one is in Drive. */
  async function keepPhoto(id, blob) {
    const im = await createImageBitmap(blob, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im.close();
    const small = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .8)); if (!small) return; const bytes = await small.arrayBuffer(); await planTx('readwrite', s => { s.put({ name: 'pin-' + id, bytes }); });
  }
  const planFile = async name => { const r = await planTx('readonly', f => f.get(name)); return r ? r.bytes : null; };
  let planBusy = false;
  async function getPlans(now) {
    const link = await getConfig('link'), tried = await getConfig('plansTried');
    if (!link || !self.document || (!now && tried && tried.key === link.key && tried.done && Math.abs(Date.now() - tried.time) < 36e5)) return;
    return navigator.locks.request('atlas46-plans', { ifAvailable: true }, async lock => {
      if (!lock) return 'busy';
      planBusy = true; let problem = null, done = false; tell();
      try {
        const answer = await call({ do: 'plans', key: link.key }), list = answer.files; if (Array.isArray(answer.pins)) await setPins(answer.pins); const have = new Set(await planTx('readonly', f => f.getAllKeys())), old = (await getConfig('plans')) || { files: [] };
        const same = new Map(old.files.map(f => [f.name, f.sha])), want = list.filter(f => !have.has(f.name) || same.get(f.name) !== f.sha), got = new Map(list.filter(f => !want.includes(f)).map(f => [f.name, f]));
        /* The list on the tablet only ever names files that are really here. New files are added before old ones go. */
        const note = () => setConfig('plans', { files: [...got.values()], need: list.length, time: Date.now() });
        for (const f of want) {
          const a = await call({ do: 'plan', key: link.key, name: f.name }), bytes = Uint8Array.from(atob(a.data), c => c.charCodeAt(0)).buffer;
          if (await sha(bytes) !== f.sha) throw Object.assign(new Error('A preplan file was damaged on the way. Trying again.'), { why: 'server' });
          await planTx('readwrite', s => { s.put({ name: f.name, bytes }); }); got.set(f.name, f); await note(); tell();
        }
        const keep = new Set(list.map(f => f.name)), shown = await pins(); shown.forEach(p => keep.add('pin-' + p.id)); await planTx('readwrite', s => { have.forEach(n => { if (!keep.has(n)) s.delete(n); }); });
        await note(); done = true;
        /* Photos on pins come last, one at a time. One that does not come is asked for again next time, and never holds anything up. */
        for (const p of shown) if (p.photo && !have.has('pin-' + p.id)) try { const a = await call({ do: 'pinphoto', key: link.key, id: p.id }); await keepPhoto(p.id, new Blob([Uint8Array.from(atob(a.data), c => c.charCodeAt(0))], { type: a.mime || 'image/jpeg' })); tell(); } catch (err) { if (err.why === 'key' || err.why === 'net') break; }
      } catch (err) {
        problem = { why: err.why || 'server', message: err.name === 'QuotaExceededError' ? 'This tablet is out of space. Clear some space, then tap Try now.' : err.message };
        if (err.why === 'key') await refusal(err);
      } finally { planBusy = false; }
      await setConfig('plansTried', { key: link.key, time: Date.now(), done, problem }); tell(); return problem && problem.why;
    });
  }
  /* ---- pins added with a tablet. 'pins' is what the company has. 'myPins' is what this tablet added or took off that the company list does not show yet. ---- */
  const setPins = list => tx('config', 'readwrite', t => { const c = t.objectStore('config'), q = c.get('myPins'); q.onsuccess = () => { const has = new Map(list.map(p => [p.id, p])); c.put(list, 'pins'); c.put((q.result || []).filter(p => p.gone ? has.has(p.id) && !has.get(p.id).gone : !has.has(p.id)), 'myPins'); }; });
  const myPin = p => tx('config', 'readwrite', t => { const c = t.objectStore('config'), q = c.get('myPins'); q.onsuccess = () => c.put([...(q.result || []).filter(x => x.id !== p.id), p], 'myPins'); });
  async function pins() { const [all, mine] = await Promise.all([getConfig('pins'), getConfig('myPins')]), by = new Map([...(all || []), ...(mine || [])].map(p => [p.id, p])); return [...by.values()].filter(p => !p.gone); }
  async function addPin(pin, photo) {
    const id = crypto.randomUUID(), now = new Date(), day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`, link = await getConfig('link'), files = [];
    if (photo) { if (photo.size > MAX_FILE) throw new Error('That photo is too large. The limit is 30 MB.'); files.push({ name: `${day} Map pin ${pin.kind.replace(/[^\w ]/g, '')} ${id.slice(0, 8)}.${(photo.type || '').split('/')[1] === 'png' ? 'png' : 'jpg'}`, mime: photo.type || 'image/jpeg', bytes: await photo.arrayBuffer() }); }
    const p = { ...pin, id, date: day, tablet: link && link.tablet || '' }; await queue({ id, app: 'Map pin', by: pin.by, title: `Map pin: ${pin.kind}`, files, pin: { ...p, photo: files.length ? files[0].name : '' } }); if (photo) try { await keepPhoto(id, photo); p.photo = true; } catch { /* the photo itself is already waiting to upload */ } await myPin(p); tell(); return p;
  }
  /* Taking one off keeps its line in the company's list, marked Remove. */
  async function dropPin(p) { await myPin({ id: p.id, gone: true }); await queue({ id: p.id, app: 'Map pin', title: 'Take a map pin off', pin: { id: p.id, gone: true } }); tell(); }
  async function planStatus() { const [p, t, link] = await Promise.all([getConfig('plans'), getConfig('plansTried'), getConfig('link')]); return { names: p ? p.files.map(f => f.name) : [], have: p ? p.files.length : 0, need: p ? p.need : 0, time: p && p.time, stamp: p ? p.files.filter(f => /json$/.test(f.name)).map(f => f.sha).join() : '', busy: planBusy, problem: t && t.problem, linked: !!link }; }

  /* ---- this tablet's profile. Built by itself the first time ATLAS opens and kept for good, so every report can say which tablet it came from.
     The ID never changes and is what tells two tablets with the same name apart. No I, L, O, 0 or 1, so it can be read out loud. ---- */
  async function profile() {
    const [saved, link] = await Promise.all([getConfig('profile'), getConfig('link')]), now = { ...(saved || {}) };
    if (!now.id) { const set = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(5)); now.id = 'T-' + [...r].map(x => set[x % set.length]).join(''); now.since = Date.now(); }
    if (self.document) { /* only the app itself can ask what kind of tablet this is */
      try {
        const u = navigator.userAgentData, m = u && u.getHighEntropyValues ? await u.getHighEntropyValues(['model', 'platformVersion']) : null;
        now.device = m ? [m.model, [m.platform, (m.platformVersion || '').split('.')[0]].filter(Boolean).join(' ')].filter(Boolean).join(', ') : /iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'iPad' : now.device || '';
      } catch { /* the profile works without it */ }
      try {
        const w = navigator.serviceWorker && navigator.serviceWorker.controller;
        if (w) now.version = await new Promise((ok, no) => { const c = new MessageChannel(); c.port1.onmessage = e => ok(e.data.version); setTimeout(no, 1500); w.postMessage('CHECK', [c.port2]); });
      } catch { /* keep the last one known */ }
    }
    if (JSON.stringify(now) !== JSON.stringify(saved)) await tx('config', 'readwrite', t => { const c = t.objectStore('config'), q = c.get('profile'); q.onsuccess = () => c.put({ ...now, id: q.result && q.result.id || now.id, since: q.result && q.result.since || now.since }, 'profile'); });
    return { ...now, id: ((await getConfig('profile')) || now).id, name: link && link.tablet || '' };
  }
  /* A one-page card about this tablet goes in its Drive folder, and is replaced when something on it changes. */
  async function sendProfile() {
    const link = await getConfig('link'), me = await profile(); if (!link) return;
    const facts = `Tablet name: ${me.name}\r\nTablet ID: ${me.id}\r\nTablet model: ${me.device || 'not known'}\r\nATLAS 46 version: ${me.version || 'not known'}\r\n`, mark = link.key.slice(0, 8) + facts;
    if (await getConfig('profileSent') === mark) return;
    const bytes = new TextEncoder().encode(`Annandale Hose Company No. 1\r\nATLAS 46 tablet profile\r\n\r\n${facts}First used: ${new Date(me.since).toLocaleDateString('en-US')}\r\nCard updated: ${new Date().toLocaleDateString('en-US')}\r\n\r\nEvery report made on this tablet carries this name and ID.\r\n`).buffer;
    try { await call({ do: 'put', key: link.key, id: crypto.randomUUID(), name: `Tablet profile ${me.id}.txt`, mime: 'text/plain', sha: await sha(bytes), folder: null, replace: true, data: base64(bytes) }); await setConfig('profileSent', mark); } catch { /* goes out next time */ }
  }

  async function status() {
    const [list, link, last, problem] = await Promise.all([tx('entries', 'readonly', t => t.objectStore('entries').getAll()), getConfig('link'), getConfig('last'), getConfig('problem')]);
    list.sort((a, b) => b.created - a.created);
    return { waiting: list.length, list, tablet: link && link.tablet, last, problem, sending, on: !!RECEIVER };
  }

  /* Call once per page. Uploads on open, when Wi-Fi returns, when the app comes back into view, and every 30 seconds while anything waits. */
  function start(onChange) {
    if (onChange) { listeners.add(onChange); onChange(); }
    const go = () => { checkIn(); upload(); };
    go();
    addEventListener('online', go);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
    setInterval(async () => { if ((await status()).waiting) go(); }, 30000);
    setInterval(() => { if (!document.hidden) checkIn(); }, 5 * 60000);
  }
  return { save, queue, upload, setup, access, checkIn, onCall, status, start, roster, station, calls, desk, profile, forget, rename, receipts, dropMail, printCheck, printers, plans: { file: planFile, status: planStatus, refresh: () => getPlans(true), /* a file that will not open is thrown out, so the next check brings a fresh copy */ again: names => planTx('readwrite', s => { names.forEach(n => s.delete(n)); }) }, pins: { list: pins, add: addPin, drop: dropPin } };
})();

