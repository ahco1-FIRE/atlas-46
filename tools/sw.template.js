/* Built by tools/build.mjs. Do not edit app/sw.js by hand. */
'use strict';
const VERSION = '__VERSION__';
const FILES = __FILES__;
const PREFIX = 'atlas46-shell-';
const CACHE = PREFIX + '__STAMP__';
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
__ENGINE__
