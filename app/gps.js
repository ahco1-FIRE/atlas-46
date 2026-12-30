/* Finds this tablet. Every ATLAS screen that needs a position uses this one, so they all follow the same rules:
   - It works with no internet, from the satellites, if the tablet has a GPS chip. Wi-Fi-only iPads have none.
   - With no internet the first position can take 2 to 4 minutes, so it does not give up early.
   - A rough answer is never passed off as a good one. The tablet says how good each reading is; anything worse than ROUGH is only shown if somebody asks for it.
   - The newest reading counts, not the best old one, because a rig keeps moving.
   Never compares the reading's own time with the tablet's clock: a tablet with a wrong clock would then find nothing. */
'use strict';
self.GPS = (() => {
  const SURE = 15, ROUGH = 30, WAIT = 300000, SETTLE = 10000; /* meters: 50 ft and 100 ft. Then 5 minutes, and 10 seconds */
  const feet = m => Math.round(m * 3.28084), far = m => { const f = feet(m); return f < 1000 ? `${Math.max(10, Math.round(f / 10) * 10)} ft` : f < 5280 ? `${(Math.round(f / 100) * 100).toLocaleString()} ft` : `${(f / 5280).toFixed(1)} miles`; };
  const apple = () => /iPad|iPhone/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const WHY = {
    none: 'This tablet cannot find its position.',
    denied: () => apple() ? 'Location is not allowed. Open Settings, Privacy & Security, Location Services. Turn it on, and allow it for Safari Websites and ATLAS 46.' : 'Location is not allowed. In Android Settings, turn on Location and allow it for ATLAS 46 or Chrome. Pick Precise.',
    nothing: () => `No position after 5 minutes. Check that Location is on and go outside under open sky.${apple() ? ' An iPad without a cellular plan slot has no GPS chip.' : ' Some tablets have no GPS chip.'}`
  };
  /* start({ step, good, end }) : step(p) on every reading, good(p) once when it is good enough, end(message) if it cannot. Returns stop(). p is { lat, lng, acc, rough, took } */
  function start({ step = () => {}, good = () => {}, end = () => {}, sure = SURE, rough = ROUGH } = {}) {
    let now = null, id = null, first = 0, over = false, timer, settle; const t0 = Date.now(), stop = () => { over = true; if (id != null) navigator.geolocation.clearWatch(id); clearTimeout(timer); clearTimeout(settle); };
    if (!navigator.geolocation) { over = true; setTimeout(() => end(WHY.none)); return stop; }
    const finish = () => { if (over || !now) return; stop(); good(now); };
    timer = setTimeout(() => { if (over) return; stop(); end(now ? '' : WHY.nothing(), now); }, WAIT);
    id = navigator.geolocation.watchPosition(p => {
      const c = p.coords; if (over || !isFinite(c.latitude) || !isFinite(c.longitude)) return; const acc = c.accuracy > 0 ? c.accuracy : 1e5, t = Date.now(); first ||= t;
      if (now && acc > now.acc * 1.5 && t - now.at < 4000) return; /* one bad reading right after a good one */
      now = { lat: c.latitude, lng: c.longitude, acc, at: t, rough: acc > rough, took: first - t0 }; step(now); if (over) return;
      if (acc <= sure) return finish(); if (acc <= rough) settle ||= setTimeout(() => { settle = 0; if (now.acc <= rough) finish(); }, SETTLE);
    }, e => { if (over) return; if (e.code === 1) { stop(); end(WHY.denied()); } else step(null); }, { enableHighAccuracy: true, maximumAge: 0 });
    return stop;
  }
  /* 40 degrees 38.46 minutes, the way a helicopter reads it. Rounds the minutes first, so it never says 60.00. */
  const dm = v => { const m = Math.round(Math.abs(v) * 6000) / 100, d = Math.floor(m / 60 + 1e-9); return `${d}\u00b0${(m - d * 60).toFixed(2).padStart(5, '0')}'`; };
  return { start, far, feet, dm, SURE, ROUGH, WAIT, offline: () => !navigator.onLine };
})();
