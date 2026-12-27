/* The live part: weather warnings, wind and river levels, for the Conditions screen. Only an extra. Nothing else waits for it, and with no internet it simply is not there.
   It asks two free government services about fixed places. It never sends where this tablet is, or anything a person typed. */
'use strict';
self.LIVE = (() => {
  const POINT = '40.64,-74.88', STATION = 'KSMQ', PLACE = 'Somerset Airport, Bedminster'; /* Annandale, and the closest airport that reports wind */
  const WARN = `https://api.weather.gov/alerts/active?point=${POINT}`, WIND = `https://api.weather.gov/stations/${STATION}/observations/latest`;
  const RIVER = 'https://api.water.noaa.gov/nwps/v1/gauges?bbox.xmin=-75.03&bbox.ymin=40.495&bbox.xmax=-74.685&bbox.ymax=40.775&srid=EPSG_4326';
  const kept = {}, FRESH = 3e5;
  async function ask(url, read) {
    const k = kept[url]; if (k && Date.now() - k.at < FRESH) return k.value; if (navigator.onLine === false) return null;
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
    try { const r = await fetch(url, { signal: stop.signal, credentials: 'omit', cache: 'no-store' }); if (!r.ok) return null; const value = read(await r.json()); kept[url] = { at: Date.now(), value }; return value; } catch { return null; } finally { clearTimeout(t); } /* a Wi-Fi sign-in page is not JSON, so it counts as nothing */
  }
  const tidy = s => String(s || '').replace(/\s+/g, ' ').trim(), RANK = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3 };
  const warnings = () => ask(WARN, d => d.features.map(f => f.properties).filter(p => p.status === 'Actual' && p.messageType !== 'Cancel' && Date.parse(p.ends || p.expires) > Date.now()).map(p => {
    const bit = k => tidy((new RegExp(`\\* ${k}\\.\\.\\.([\\s\\S]*?)(?=\\n\\s*\\* |$)`).exec(p.description || '') || [])[1]);
    return { event: tidy(p.event), rank: RANK[p.severity] ?? 4, until: Date.parse(p.ends || p.expires), what: bit('WHAT') || tidy(p.headline), when: bit('WHEN'), todo: tidy(p.instruction) };
  }).sort((a, b) => a.rank - b.rank || a.until - b.until)).then(l => l && l.filter(w => w.until > Date.now()));
  const SIDE = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'], mph = k => Math.round(k / 1.609344);
  const wind = () => ask(WIND, d => { const p = d.properties, s = p.windSpeed && p.windSpeed.value, at = Date.parse(p.timestamp), a = p.windDirection && p.windDirection.value, g = p.windGust && p.windGust.value; if (s == null || !(Date.now() - at < 5.4e6)) return null; return { at, place: PLACE, speed: mph(s), gust: g ? mph(g) : 0, from: mph(s) && a != null ? SIDE[Math.round(a / 45) % 8] : '', temp: p.temperature && p.temperature.value != null ? Math.round(p.temperature.value * 1.8 + 32) : null, damp: p.relativeHumidity && p.relativeHumidity.value != null ? Math.round(p.relativeHumidity.value) : null }; });
  const STAGE = { no_flooding: [4, 'Below flood stage'], action: [3, 'Close to flood stage'], minor: [2, 'MINOR FLOODING'], moderate: [1, 'MODERATE FLOODING'], major: [0, 'MAJOR FLOODING'] };
  const rivers = () => ask(RIVER, d => d.gauges.map(g => ({ g, o: g.status && g.status.observed })).filter(({ g, o }) => o && o.primary > -100 && o.primaryUnit === 'ft' && !/reservoir/i.test(g.name) && Date.now() - Date.parse(o.validTime) < 2.16e7).map(({ g, o }) => { const s = STAGE[o.floodCategory]; return { id: g.lid, name: tidy(g.name), feet: o.primary, rank: s ? s[0] : 5, stage: s ? s[1] : '', at: Date.parse(o.validTime), far: Math.hypot((g.longitude + 74.88) * .76, g.latitude - 40.64) }; }).sort((a, b) => Math.min(a.rank, 4) - Math.min(b.rank, 4) || a.far - b.far));
  /* State traffic cameras near us that gave a picture when they were last checked, December 27, 2026: where it is, then the two things to pick on the 511NJ page. */
  const cameras = [['Route 31 at I-78, Clinton Township', 'NJ-31 Tour', 'NJ-31 @ I-78 Camera #2'], ['Flemington Circle, Route 12 side', 'NJ-31 Tour', 'NJ-31 @ NJ-12 / Flemington Circle'], ['Flemington Circle, Route 202 side', 'NJ-31 Tour', 'NJ-31 @ US-202 / Flemington Circle']];
  return { warnings, wind, rivers, cameras };
})();
