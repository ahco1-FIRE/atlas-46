/* Built by tools/build.mjs. Do not edit app/sw.js by hand. */
'use strict';
const VERSION = '1.0.0';
const FILES = [
 [
  "app.css",
  "sha256-HGeUUJGAr/nRdGU/XPPrjIZ7nqKDCd1/QRkRTaxO1R4="
 ],
 [
  "app.js",
  "sha256-uRUu4EkHaJWZLjHYLidp6AvcLKItLX8Z37By+/0dTOo="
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
  "icons/apple-touch-icon.png",
  "sha256-YXu6A2SGAqq0L7c39AT4fXXX2isGsIlBkaAuC8mBcEQ="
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
  "sha256-1kPiNHS8jcZm9ocA7y5pKI/V0t9CElhjNaZHvbJ28q0="
 ],
 [
  "manifest.webmanifest",
  "sha256-+sie3qU9z3rOiqwMiDIK2XKFkfR6SsfKzcuHYDnjsBM="
 ]
];
const PREFIX = 'atlas46-shell-';
const CACHE = PREFIX + '1.0.0-d6d12ba7';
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
