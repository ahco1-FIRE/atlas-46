/* ATLAS Recon: reads the directory and answers "what do we know about this address?". No screen code here, so the tests can use it too.
   The directory comes only from the locked company Drive. Nothing about any building is in this public file. */
'use strict';
self.PLANS = (() => {
  const SUFFIX = { STREET: 'ST', AVENUE: 'AVE', AV: 'AVE', ROAD: 'RD', DRIVE: 'DR', COURT: 'CT', LANE: 'LN', PLACE: 'PL', CIRCLE: 'CIR', TERRACE: 'TER', BOULEVARD: 'BLVD', PARKWAY: 'PKWY', TURNPIKE: 'TPKE', HIGHWAY: 'HWY', SQUARE: 'SQ', TRAIL: 'TRL', EXTENSION: 'EXT', CROSSING: 'XING', PLAZA: 'PLZ', MOUNT: 'MT', MOUNTAIN: 'MTN', SAINT: 'ST', NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W' };
  /* One spelling for every street, whoever typed it: Beaver Avenue = BEAVER AVE, and NJ-31, State Highway 31 and Rt. 31 are all RT 31. */
  function norm(s) {
    s = String(s || '').toUpperCase().replace(/\bCOUNTY ROAD (?=\d)/, 'COUNTY RT ').replace(/\bNEW JERSEY (?=\d)/, 'NJ ').replace(/['.]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').map(w => SUFFIX[w] || w).join(' ');
    return turn(s.replace(/\b(?:(?:NEW JERSEY|NJ|US|STATE|COUNTY|INTERSTATE|OLD (?=RT|ROUTE|HWY))\s*)*(?:ROUTE|RTE|RT|HWY|CR|SR|I|NJ|US|INTERSTATE)\s*(\d{1,3})\b/g, (m, n) => (/^OLD/.test(m) ? 'OLD ' : '') + 'RT ' + n).replace(/\b(RT \d{1,3}) (?:[NSEW]|[NSEW]B)\b/, '$1').trim()); /* north or south does not matter: the state writes none */
  }
  const turn = s => s.replace(/^(.+ (?:ST|AVE|RD|DR)) ([NSEW])$/, '$2 $1'); /* Main St W is West Main St */
  /* "5 Revere Court, Clinton Township, New Jersey" becomes its number, street and town. */
  function split(a) {
    const part = String(a || '').split(','), m = /^\s*(\d+ 1\/2|\d+[A-Za-z]?|(?!I(?:78|287)\b)[A-Za-z]\d{1,3})(?:\s*-\s*\d+)?\s+(.+)$/.exec(part[0]);
    return m ? { n: m[1].toUpperCase(), s: norm(m[2]), t: (part[1] || '').trim() } : { n: '', s: norm(part[0]), t: (part[1] || '').trim() };
  }
  const YARD = 1.11195; /* one step on the map, north to south, in meters */
  const FEET = 3.28084;
  const DRY = /OUT OF SERVICE|\bOOS\b/i, MAYBE = 'POTENTIALLY IN SERVICE, not confirmed';

  function open(D) {
    const P = D.places, N = P.n.length, squeeze = Math.cos((D.from[1] + D.size[1] / 2e5) * Math.PI / 180);
    const meters = (x1, y1, x2, y2) => Math.hypot((x1 - x2) * squeeze, y1 - y2) * YARD;
    const compass = (x1, y1, x2, y2) => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(Math.atan2((x2 - x1) * squeeze, y2 - y1) / Math.PI * 4 + 8) % 8];
    const names = D.streets.map(norm), byStreet = new Map(), byDoor = new Map();
    names.forEach((s, j) => byStreet.has(s) ? byStreet.get(s).push(j) : byStreet.set(s, [j]));
    const rows = D.streets.map(() => []);
    for (let j = 0; j < N; j++) { rows[P.s[j]].push(j); const k = P.n[j].toUpperCase() + ' ' + names[P.s[j]]; byDoor.has(k) ? byDoor.get(k).push(j) : byDoor.set(k, [j]); }
    /* Same number and street can exist in two towns, so take the one closest to the pin. */
    function door(a, x, y, far = 1600) {
      const q = split(a), found = byDoor.get(q.n + ' ' + q.s); if (!q.n || !found) return -1;
      const town = q.t && norm(q.t), same = found.filter(j => norm(D.towns[P.t[j]]) === town);
      if (x == null) return (same.length ? same : found)[0];
      const near = found.map(j => [meters(x, y, P.x[j], P.y[j]), j]).sort((a, b) => a[0] - b[0])[0]; return near[0] < far ? near[1] : same.length ? same[0] : -1;
    }
    const at = new Map(), add = (j, what) => { if (j < 0) return; at.has(j) ? at.get(j).push(what) : at.set(j, [what]); };
    /* An address on the map that the state does not list still gets a place of its own, so everything there comes up together. */
    const nearTown = (x, y) => { let best = 0, b = 1e9; for (let j = 0; j < N; j++) { const m = Math.abs(P.x[j] - x) + Math.abs(P.y[j] - y); if (m < b) { b = m; best = P.t[j]; } } return best; };
    function make(a, x, y) {
      const q = split(a); if (!q.n || !q.s) return -1; let s = (byStreet.get(q.s) || [])[0];
      if (s === undefined) { s = D.streets.push(String(a).split(',')[0].replace(/^\s*\d+[A-Za-z]?(\s*-\s*\d+)?\s+/, '')) - 1; names.push(q.s); rows.push([]); byStreet.set(q.s, [s]); }
      const j = P.n.push(q.n) - 1, k = q.n + ' ' + q.s; P.s.push(s); P.t.push(nearTown(x, y)); P.x.push(x); P.y.push(y); P.f.push(-1); if (P.a) P.a.push(0); rows[s].push(j); byDoor.has(k) ? byDoor.get(k).push(j) : byDoor.set(k, [j]); return j;
    }
    /* The company's hydrant list also holds draft points, tanks and ponds, foam monitors, and one marked not for fire department use. Each goes where it belongs. */
    const kindNo = k => { let n = D.kinds.indexOf(k); if (n < 0) n = D.kinds.push(k) - 1; return n; };
    D.hydrants = D.hydrants.filter(h => {
      const name = h.t || '', src = h.source || '', all = `${name} ${h.notes || ''}`; h.pvt = /PVT|PRIVATE/i.test(name);
      if (/not for fire/i.test(all)) { h.ok = 0; h.s = 'Not for fire department use'; return true; }
      const fill = /DRY HYD|TANK|LAKE|POND|RIVER|STREAM|RESERVOIR|CISTERN|POOL/i.test(src) || /DRAFT|CIST|POND|TANK/i.test(name), foam = /MONITOR/i.test(src) || /^HYDRANT MONITOR/i.test(h.notes || ''), fdc = /\bFDC\b/i.test(name);
      if (!fill && !foam && !fdc) return true;
      D.items.push({ i: h.i, k: kindNo(fdc ? 'FDC' : fill ? 'Fill site' : 'Foam monitor or connection'), t: name, n: [h.ok ? '' : 'OUT OF SERVICE', h.notes, h.size && 'Outlets ' + h.size, h.thread && !/^(N\/A|NONE)$/i.test(h.thread) && 'Thread ' + h.thread].filter(Boolean).join('. '), a: h.addr || '', x: h.x, y: h.y, d: [], ...(h.co ? { co: h.co } : {}), ...(/SEASONAL/i.test(src) ? { season: 1 } : {}) }); return false;
    });
    /* An FDC filed under another name, going by its own title or the first word of its own note. */
    D.items.forEach(m => { if (/^(FDC|Fire Department Connection)$/i.test((m.t || '').trim()) || (D.kinds[m.k] === 'Standpipe Connection' && /^\W*FDC\b/i.test(m.n || ''))) m.k = kindNo('FDC'); });
    (D.stations || []).forEach(s => D.items.push({ k: kindNo('Fire house'), t: s.name, n: '', a: `${s.addr}, ${s.town}`, x: s.x, y: s.y, d: [], st: s.no, src: 'Hunterdon County directory, December 2026' }));
    /* Landing zones and fill sites, one entry each. The company's list has some of them twice, under two numbers. sites is the list after every one was checked against its coordinates and the 2025 aerial photo. */
    { const drop = new Set(); for (const s of D.sites || []) { const l = s.ids.map(i => D.items.find(m => String(m.i) === i)).filter(Boolean); if (!l.length) continue; const m = l[0]; Object.assign(m, { site: s, x: s.x, y: s.y, k: s.t === 'F' ? kindNo('Fill site') : m.k, t: s.name, season: l.some(q => q.season) ? 1 : 0, n: [l.some(q => q.season) && 'Listed as SEASONAL: the water can be low or gone', s.gal && `${s.gal.toLocaleString()} gallons`, s.note.replace(/\.$/, ''), s.tags && `On the list as ${s.tags}`].filter(Boolean).join('. ') }); l.slice(1).forEach(q => drop.add(q)); if (s.t === 'L') D.items.forEach(q => { if (D.kinds[q.k] === 'Airport or heliport' && Math.hypot(q.x - s.x, q.y - s.y) < 40) drop.add(q); }); } if (drop.size) D.items = D.items.filter(m => !drop.has(m)); }
    /* PUBLISHED means one thing: the company put it on its own list with a fill site number, and the list does not contradict itself. pub in sites overrides that, 1 or 0, when the officers decide. Everything else that holds water is ALTERNATIVE, and no screen may offer it as a published one. */
    D.items.forEach(m => { const k = D.kinds[m.k]; if (k === 'Fill site' || k === 'Non-Hydrant Water Source') m.k = kindNo(m.site && !m.co && (m.site.pub ?? (m.site.tags && !m.site.ask)) && !DRY.test(m.t + m.n) ? 'Published fill site' : 'Alternative fill site');
      /* Jason, 1 January 2027: on the list is not proof that it works. Until sure says who checked it and when, it is POTENTIALLY in service, and the note says so on every screen. */
      if (D.kinds[m.k] === 'Published fill site') { m.sure = m.site.sure || ''; m.n = `${m.sure ? `Confirmed in service, ${m.sure}` : MAYBE}. ${m.n}`; } });
    /* A company crossing pin on top of the same federal crossing is one crossing. The federal one has the ID, the milepost and the number to call. */
    { const no = n => D.kinds.indexOf(n), a = no('Railroad crossing ID'), b = no('Railroad Crossing'), ids = D.items.filter(m => m.k === a); if (ids.length) D.items = D.items.filter(m => m.k !== b || !ids.some(q => meters(m.x, m.y, q.x, q.y) < 40)); }
    /* Ponds and lakes of an acre or more, from the state water map, each with one water tower on the water itself. Left out where a company pin or a possible draft spot already marks it. */
    { const run = s => { const o = []; let x = 0, y = 0; for (let i = 0; i < s.length; i += 2) o.push([x += s[i], y += s[i + 1]]); return o; }, wet = ['Published fill site', 'Alternative fill site', 'Possible draft spot'], pins = D.items.filter(m => wet.includes(D.kinds[m.k])), done = [];
      /* The closest edge, minus when the spot is on dry land. */
      const deep = (R, x, y) => { let b = 1e9, on = false; for (const p of R) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [x1, y1] = p[j], [x2, y2] = p[i], ax = (x2 - x1) * squeeze, ay = y2 - y1, px = (x - x1) * squeeze, py = y - y1, t = Math.max(0, Math.min(1, (px * ax + py * ay) / (ax * ax + ay * ay || 1))); b = Math.min(b, Math.hypot(px - t * ax, py - t * ay)); if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) on = !on; } return (on ? b : -b) * YARD; };
      for (const [name, acres, rings] of [...D.ponds || []].sort((a, b) => b[1] - a[1])) {
        if (acres < 1) break; if (/\b(CREEK|RIVER|BROOK|BRANCH)$/i.test(name)) continue; const R = rings.map(run), X = R[0].map(q => q[0]), Y = R[0].map(q => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
        if (acres < 10 && pins.some(m => m.x > x0 - 80 && m.x < x1 + 80 && m.y > y0 - 80 && m.y < y1 + 80 && deep(R, m.x, m.y) > -60)) continue;
        let best = [-1e9]; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const x = x0 + (x1 - x0) * i / 12, y = y0 + (y1 - y0) * j / 12, d = deep(R, x, y); if (d > best[0]) best = [d, x, y]; } if (best[0] < 0) continue;
        if (name && done.some(q => q[0] === name && Math.hypot(q[1] - best[1], q[2] - best[2]) < 700)) continue; done.push([name, best[1], best[2]]);
        D.items.push({ i: '', k: kindNo('Pond or lake'), t: name || 'Pond', n: `${acres >= 10 ? Math.round(acres).toLocaleString('en-US') : acres.toFixed(1)} acres. Nobody has checked depth, or whether an engine can reach it`, a: '', x: Math.round(best[1]), y: Math.round(best[2]), d: [], src: 'State water map, 2020' });
      } }
    D.items.forEach((m, k) => {
      m.kind = D.kinds[m.k]; m.no = k; m.t = (m.t || '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim(); m.n = (m.n || '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
      /* On a house number marker, the number a member typed beats the address the map guessed. */
      const typed = m.kind === 'Building/House Number' && split(m.t).n && split(m.t).s ? m.t : ''; m.p = typed ? door(typed, m.x, m.y, 800) : -1;
      /* The same goes for an address typed anywhere in a note, if it exists close to the pin. */
      if (m.p < 0) for (const f of (m.t + ' . ' + m.n).matchAll(/(?<!\d\s+)(?<!\d-)\b(\d{1,4}[A-Za-z]?(?:-\d+)?\s+(?:(?:RT|RTE|ROUTE|US|NJ)[ .-]*(?:RT[ .]*)?\d{1,3}|(?:[A-Za-z.]+\s+){1,3}?(?:ROAD|RD|STREET|ST|AVENUE|AVE|DRIVE|DR|LANE|LN|COURT|CT|PLACE|PL|CIRCLE|CIR|TERRACE|WAY|RUN)))\b/gi)) { m.p = door(f[1], m.x, m.y, 500); if (m.p >= 0) break; }
      if (m.p < 0) m.p = door(m.a, m.x, m.y); if (m.p < 0 && m.kind !== 'Fire house') m.p = make(typed || m.a, m.x, m.y);
      m.same = !!typed && m.p >= 0 && names[P.s[m.p]] === split(typed).s && P.n[m.p].toUpperCase() === split(typed).n; add(m.p, m);
    });
    const planAt = new Map();
    D.plans.forEach(p => { p.p = door(p.a); if (p.p >= 0) planAt.has(p.p) ? planAt.get(p.p).push(p) : planAt.set(p.p, [p]); });
    const address = j => `${P.n[j]} ${D.streets[P.s[j]]}`, townOf = j => D.towns[P.t[j]];
    const known = j => (at.get(j) || []).some(m => !m.same && !m.src) || planAt.has(j);

    /* ---- search: a number and street, a street, or a name ---- */
    const named = [];
    D.items.forEach(m => { if (m.kind === 'Gate' || m.kind === 'Pond or lake' && m.t === 'Pond') return; if (m.kind === 'Pond or lake') { named.push({ w: norm(m.t), t: m.t, item: m, minor: 1 }); return; } if (m.kind === 'Fire house') { named.push({ w: norm(`Station ${m.st} ${m.t}`), t: `Station ${m.st}: ${m.t}`, item: m, minor: -8 }, { w: norm(`${m.t} firehouse fire house`), t: `Station ${m.st}: ${m.t}`, item: m, minor: 1 }, { w: norm(m.a.split(',')[0]), t: `Station ${m.st}: ${m.t}`, item: m, minor: 1 }); return; } const t = ['Solar Panel', 'Building/House Number'].includes(m.kind) ? m.t : [m.t, m.n].filter(Boolean).join('. '); if (t && !m.same) named.push({ w: norm(t), t: t.length > 70 ? t.slice(0, 67) + '...' : t, item: m, minor: m.kind === 'Solar Panel' ? 5 : 0 }); });
    D.plans.forEach(p => named.push({ w: norm(p.name), t: p.name, place: p.p, plan: p }));
    Object.entries(P.l).forEach(([j, t]) => named.push({ w: norm(t), t, place: +j }));
    /* Business names from a public list. Ones that match no address keep only their own spot. */
    const signs = new Map(); (D.names || []).forEach(r => { if (r[0] >= 0) signs.has(r[0]) ? signs.get(r[0]).push(r) : signs.set(r[0], [r]); named.push(r[0] >= 0 ? { w: norm(r[1]), t: r[1], place: r[0], minor: 1 } : { w: norm(r[1]), t: r[1], sign: { t: r[1], what: r[2], phone: r[3], addr: r[4], x: r[5], y: r[6] }, minor: 2 }); });
    D.hydrants.forEach(h => { if (h.t) named.push({ w: norm(h.t), t: h.t, hydrant: h }); });
    D.zones.forEach(z => named.push({ w: norm(z.n), t: z.n, zone: z }));
    const fits = (words, name) => { const w = name.split(' '); let from = 0; return words.every(q => { for (let k = from; k < w.length; k++) if (w[k].startsWith(q)) { from = k + 1; return true; } return false; }); };
    const home = t => /^Clinton Township$/.test(t) ? 0 : /^(Clinton Town|Lebanon)$/.test(t) ? .4 : 1, ours = t => /^(Clinton Township|Clinton Town|Lebanon)$/.test(t) ? 0 : .6;
    const spoken = t => ({ 'Clinton Town': 'Town of Clinton', Lebanon: 'Lebanon Borough' })[t] || t; /* the way people say it */
    /* A town typed at the end, the way people really type it: "96 main st lebanon", "96 main st, lebanon boro", "9 robert dr clinton twp nj 08801", or a mailing name like Annandale that is not a town at all. */
    const short = [...new Set(D.towns.map(t => norm(t.replace(/ (Township|Borough|Town)$/, ''))))].sort((a, b) => b.length - a.length), KINDS = { TWP: 'Township', TWSP: 'Township', TOWNSHIP: 'Township', BORO: 'Borough', BOROUGH: 'Borough', TOWN: 'Town' };
    /* The town that was typed comes first, then the rest. An exact house number in another town still beats a longer number in the right one. */
    const favor = (list, town, kind) => list.map(r => { if (r.street != null) { const at = rows[r.street].filter(j => norm(townOf(j).replace(/ (Township|Borough|Town)$/, '')) === town); return at.length ? { ...r, only: at, towns: [...new Set(at.map(j => spoken(townOf(j))))], count: at.length } : { ...r, rank: r.rank + 50, away: true }; } const j = r.place >= 0 ? r.place : -1, t = j >= 0 ? townOf(j) : '', yes = t && norm(t.replace(/ (Township|Borough|Town)$/, '')) === town; return { ...r, rank: r.rank + (yes ? kind && !(kind === 'Borough' ? !/ (Township|Town)$/.test(t) : t.endsWith(' ' + kind)) ? 20 : 0 : 50), ...(yes || !t ? {} : { away: true }) }; }).sort((x, y) => x.rank - y.rank);
    const townIn = t => { let s = norm(t).replace(/^TOWN OF (.+)$/, '$1 TOWN'), kind = ''; const m = / ?(\w+)$/.exec(s); if (m && KINDS[m[1]] && s !== m[1]) { kind = KINDS[m[1]]; s = s.slice(0, -m[0].length); } return [s, kind]; };
    function search(text, most = 30) {
      if (coords(text)) return look(text, most); const m = milesIn(text); if (m) return Object.assign(m.slice(0, 8), { none: m.none }); text = String(text).slice(0, 200); text = text.replace(/^\s*(?:fire\s+)?hydrant\s+(?=[a-z]+-?\d)/i, ''); /* "Hydrant CT-186" is CT-186 */
      const cut = text.replace(/[\s,]+(?:n\.?\s?j\.?|new jersey)?[\s,]*(?:0[78]\d{3}(?:-\d{4})?)?\s*$/i, ''), [base, after] = (cut || text).split(',').map(t => t.trim());
      if (after) { const [town, kind] = townIn(after), out = look(base, 200); if (out.length) return (short.includes(town) ? favor(out, town, kind) : out).slice(0, most); }
      const out = look(base, most); if (out.length) return out;
      const q = split(base), num = q.n ? q.n + ' ' : '', [s, kind] = townIn(q.s.replace(/ TOWN OF (.+)$/, ' $1 TOWN')), t = short.find(n => s.endsWith(' ' + n)); if (t) { const got = look(num + s.slice(0, -t.length - 1), 200); if (got.length) return favor(got, t, kind).slice(0, most); }
      /* Still nothing, but there is a house number: leave off the last word, up to three, until something fits. */
      if (q.n) for (let w = s.split(' '), k = 1; k < 4 && w.length - k > 0; k++) { if (/\d/.test(w[w.length - k]) || w[w.length - k - 1] === 'RT') break; /* a route number is never left off: Route 173 is not Route 635 */ const got = look(num + w.slice(0, -k).join(' '), most); if (got.length) return got.map(r => ({ ...r, guess: true })); }
      return out;
    }
    const also = new Map(); (D.also || []).forEach(([k, street, town]) => { const s = D.streets.indexOf(street), key = norm(k); if (s < 0) return; also.has(key) ? also.get(key).push([s, street, town]) : also.set(key, [[s, street, town]]); });
    /* Is this result the very address that was typed? If not, it must never open by itself. */
    const TYPES = new Set('ST AVE RD DR CT LN PL CIR TER BLVD PKWY TPKE HWY SQ TRL EXT XING PLZ WAY RUN'.split(' '));
    const exact = (text, r, all = []) => { const q = split(text); if (!q.n || r.mile || r.spot || /^\s*\d+[A-Za-z]?\s*$/.test(text)) return true; if (r.guess || r.away) return false;
      /* The street has to be the one that was typed, not one whose name only contains it: 7 Cokesbury Road is not 7 Cokesbury Califon Road. When only part was typed, like "2 sample", it opens if it can be just one street. */
      if (r.place >= 0 && !r.alias) {
        const side = z => (/\b([NSEW])(?:ORTH|OUTH|AST|EST)?\.?\s*$/i.exec(z) || ['', ''])[1].toUpperCase(), d1 = side(String(text).split(',')[0]), d2 = side(D.streets[P.s[r.place]]); if (d1 && d2 && d1 !== d2) return false;
        let s = split(String(text).split(',')[0]).s; const name = names[P.s[r.place]]; if (!names.includes(s)) { const [k] = townIn(s.replace(/ TOWN OF (.+)$/, ' $1 TOWN')), t = short.find(n => k.endsWith(' ' + n)); if (t) s = split('1 ' + k.slice(0, -t.length - 1)).s; }
        if (s !== name && (names.includes(s) || s.split(' ').some(t => TYPES.has(t)) || all.some(o => o.place >= 0 && P.s[o.place] !== P.s[r.place] && P.n[o.place].toUpperCase() === q.n))) return false;
      }
      return r.place >= 0 ? P.n[r.place].toUpperCase() === q.n : !!r.item && split(r.item.a).n === q.n || !!r.hydrant || !!r.title && norm(r.title).startsWith(norm(text)); };
    function look(text, most) {
      const c = coords(text); if (c) { const x = Math.round((c.lng - D.from[0]) * 1e5), y = Math.round((c.lat - D.from[1]) * 1e5), f = D.far || [0, 0, ...D.size]; return [{ spot: { x, y, lat: c.lat, lng: c.lng, on: x >= f[0] && y >= f[1] && x <= f[2] && y <= f[3] }, title: `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}` }]; }
      const q = split(text), out = [], words = q.s.split(' ').filter(Boolean); if (!q.n && !words.length) return out;
      const bare = /^\s*\d+[A-Za-z]?\s*$/.test(text) ? text.trim().toUpperCase() : '';
      if (q.n) {
        names.forEach((s, k) => { if (!fits(words, s)) return; for (const j of rows[k]) { const n = P.n[j].toUpperCase(); if (n.startsWith(q.n)) out.push({ place: j, rank: (n === q.n ? 0 : 100 + n.length) + (s === q.s ? 0 : s.startsWith(q.s) ? 2 : 4) + home(townOf(j)) + (known(j) ? 0 : .5) }); } });
        /* A road by its other name: Route 173 is Old Highway 22 in Clinton. Only for a house number that is really there. */
        for (const [k, street, town] of also.get(q.s) || []) for (const j of rows[k] || []) if (P.n[j].toUpperCase() === q.n && D.towns[P.t[j]] === town) out.push({ place: j, alias: q.s, rank: 2 + home(town) });
        /* Items on the map whose address the state does not list still have to be findable. */
        D.items.forEach(m => { if (m.p >= 0) return; const a = split(m.a); if (a.n.startsWith(q.n) && fits(words, a.s)) out.push({ item: m, title: m.a.split(',').slice(0, 2).join(','), rank: (a.n === q.n ? 1 : 101) }); });
      } else if (!bare) {
        names.forEach((s, k) => { if (rows[k].length && fits(words, s)) { const towns = [...new Set(rows[k].map(j => spoken(townOf(j))))]; out.push({ street: k, title: D.streets[k], towns, count: rows[k].length, rank: (words.length > 1 && s === q.s ? 1 : words.length > 1 && s.endsWith(' ' + q.s) ? 2 : words.length === 1 && s.startsWith(q.s + ' ') && s.split(' ').length === 2 ? 4 : s.startsWith(q.s) ? 10 : 14) + Math.min(...towns.map(home), 1) }); } });
      }
      const nameWords = norm(text).split(' ').filter(Boolean);
      if (nameWords.join('').length > 1) for (const n of named) if (fits(nameWords, n.w)) out.push({ ...n, title: n.t, rank: (n.w.startsWith(nameWords[0]) ? 6 : 16) + (n.plan ? -3 : 0) + (n.minor || 0) + (n.place >= 0 ? ours(townOf(n.place)) - 2 : 0) }); /* a building comes before a pin or a landing zone of the same name */
      out.sort((a, b) => a.rank - b.rank);
      const seen = new Set(); return out.filter(r => { const k = [r.place, r.street, r.hydrant && (r.hydrant.i || r.hydrant.x), r.sign && r.sign.t + r.sign.x, r.trail && r.trail.t + r.trail.park, r.zone && r.zone.n, r.item && r.title, r.plan && r.plan.name].join('|'); return !seen.has(k) && seen.add(k); }).slice(0, most);
    }

    const inRing = (p, x, y) => { let c = false; for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2) if (p[a + 1] > y !== p[b + 1] > y && x < (p[b] - p[a]) * (y - p[a + 1]) / (p[b + 1] - p[a + 1]) + p[a]) c = !c; return c; };
    const zonesAt = (x, y) => D.zones.filter(z => inRing(z.p, x, y)).filter((z, k, all) => all.findIndex(q => q.n === z.n) === k);
    const nearest = (list, x, y, n, far) => list.map(h => ({ h, m: meters(x, y, h.x, h.y) })).filter(r => r.m <= far).sort((a, b) => a.m - b.m).slice(0, n).map(r => ({ ...r, feet: Math.round(r.m * FEET / 10) * 10, way: compass(x, y, r.h.x, r.h.y) }));
    function closest(x, y, far = 45) { let best = -1, b = far; for (let j = 0; j < N; j++) { if (Math.abs(P.y[j] - y) > 60) continue; const m = meters(x, y, P.x[j], P.y[j]); if (m < b) { b = m; best = j; } } return best; }
    /* How far to a line or a shore: the closest point on any of its edges, not just its corners. */
    const chain = s => { const o = []; let x = 0, y = 0; for (let i = 0; i < s.length; i += 2) o.push(x += s[i], y += s[i + 1]); return o; };
    const ponds = (D.ponds || []).filter(p => p[1] >= .25).map(p => ({ t: p[0], acres: p[1], r: p[2].map(chain) })), lines = (D.hv || []).map(h => ({ volts: h[0], r: [chain(h[1])] })), trails = (D.trails || []).map(t => ({ t: t[0], color: t[1], ground: t[2], park: t[3], r: [chain(t[4])] })), flood = (D.flood || []).map(f => ({ z: f[0], r: f[1].map(chain) }));
    function edge(shape, x, y) { let b = 1e9, bx = 0, by = 0; for (const p of shape.r) for (let i = 2; i < p.length; i += 2) { const x1 = p[i - 2] * squeeze, y1 = p[i - 1], dx = p[i] * squeeze - x1, dy = p[i + 1] - y1, t = Math.max(0, Math.min(1, ((x * squeeze - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1))), qx = x1 + t * dx, qy = y1 + t * dy, d = Math.hypot(qx - x * squeeze, qy - y); if (d < b) { b = d; bx = qx / squeeze; by = qy; } } return { m: b * YARD, feet: Math.round(b * YARD * FEET / 10) * 10, way: compass(x, y, bx, by), h: shape }; }
    { const seen = new Set(); trails.forEach(t => { const k = t.t + t.park; if (seen.has(k)) return; seen.add(k); named.push({ w: norm(t.t), t: t.t, trail: t, minor: 1 }); }); }
    /* The closest trails, each one named once. */
    function trailsNear(x, y, far, n) { const by = new Map(); for (const t of trails) { const e = edge(t, x, y), k = t.t + t.park; if (e.m <= far && (!by.has(k) || by.get(k).m > e.m)) by.set(k, e); } return [...by.values()].sort((a, b) => a.m - b.m).slice(0, n); }
    /* Who and what is inside a circle: addresses by street, places with people who may need help, and the roads that cross its edge. */
    function inside(x, y, feet) {
      const r = feet / FEET, by = new Map(), use = {}; let count = 0, units = 0;
      for (let j = 0; j < N; j++) { if (Math.abs(P.y[j] - y) * YARD > r || meters(x, y, P.x[j], P.y[j]) > r) continue; count++; units += Math.max(1, P.u[j] || 1); const k = P.s[j] + '|' + P.t[j]; by.has(k) ? by.get(k).push(j) : by.set(k, [j]); const f = P.f[j] >= 0 ? D.facts[P.f[j]][0] : ''; if (/^(Commercial|Industrial)/.test(f)) use.business = (use.business || 0) + 1; }
      const door = j => parseInt(P.n[j].replace(/^\D+/, ''), 10) || 0, streets = [...by.values()].map(l => { l.sort((a, b) => door(a) - door(b)); return { street: D.streets[P.s[l[0]]], town: spoken(townOf(l[0])), from: P.n[l[0]], to: P.n[l[l.length - 1]], count: l.length }; }).sort((a, b) => b.count - a.count);
      const edgeRoads = new Map(); for (const q of roads || []) { const e = edge(q, x, y); if (e.m <= r && q.r.some(p => { for (let i = 0; i < p.length; i += 2) if (meters(x, y, p[i], p[i + 1]) > r) return true; return false; })) edgeRoads.set(q.key, { name: q.n }); } /* it comes inside, and it also goes outside */
      const near = l => nearest(l, x, y, 99, r); return { count, units, business: use.business || 0, streets, people: near(people), stations: near(power), tanks: near([...tanks, ...chemicals]), roads: [...edgeRoads.values()].sort((a, b) => a.name.localeCompare(b.name)) };
    }
    const inShape = (shape, x, y) => shape.r.filter(p => inRing(p, x, y)).length % 2 === 1;
    const sets = [], kinds = (...k) => { const l = D.items.filter(m => k.includes(m.kind)); sets.push([k, l]); return l; }, drafts = kinds('Possible draft spot'), landing = kinds('Helicopter Landing Zone', 'Airport or heliport'), marks = kinds('Mile/Road', 'Highway exit'), limits = kinds('Weight or height limit', 'Bridge Height Restriction', 'Road/Bridge Weight Restriction', 'Road/Bridge Closure'), tracks = kinds('Railroad crossing ID', 'Railroad Crossing'), people = kinds('School or day care', 'Nursing home', 'Child care center', 'Senior or apartment housing', 'Public place'), tanks = kinds('Underground fuel tanks'), power = kinds('Electric substation'), parks = kinds('Park access');
    const chemicals = kinds('Chemicals on site', 'Battery storage site', 'Business hazard');
    const water = kinds('Published fill site').filter(m => !DRY.test(m.t + m.n));

    /* ---- cross streets: where the state's road pieces of two different names meet ---- */
    let roads = null, corners = null;
    const plain = n => n && n !== 'Unnamed Segment' && !/^FR |\bto\b.*(I-|RT|US)|RAMP/i.test(n);
    function streets(M) {
      roads = []; const meet = new Map();
      for (const [c, k, s, , , up = 0] of M.roads) { const n = M.names[k]; if (!plain(n) || c === 1) continue; const p = chain(s), key = norm(n); roads.push({ n, key, r: [p] }); for (const at of [0, p.length - 2]) { const w = p[at] + ',' + p[at + 1] + '^' + (at ? up & 3 : up >> 2); /* roads on different levels do not meet */ if (!meet.has(w)) meet.set(w, { x: p[at], y: p[at + 1], names: new Map() }); meet.get(w).names.set(key, n); } }
      corners = [...meet.values()].filter(c => c.names.size > 1);
    }
    /* The road you are on, and the closest crossing each way along it. */
    function cross(x, y, street, far = 150) {
      if (!roads) return null; const key = street && norm(street); let best = null;
      for (const r of roads) { if (key && r.key !== key) continue; const e = edge(r, x, y); if (!best || e.m < best.m) best = e; } if (!best || best.m > far) return null;
      const on = best.h, seen = [], list = corners.filter(c => c.names.has(on.key)).map(c => ({ c, m: meters(x, y, c.x, c.y) })).sort((a, b) => a.m - b.m).filter(r => r.m < 3300);
      for (const r of list) { const name = [...r.c.names].filter(([k]) => k !== on.key).map(([, n]) => n).join(' and '), dx = (r.c.x - x) * squeeze, dy = r.c.y - y; if (!seen.length || (seen.length === 1 && dx * seen[0].dx + dy * seen[0].dy < 0 && name !== seen[0].name)) seen.push({ name, dx, dy, feet: Math.round(r.m * FEET / 10) * 10, way: compass(x, y, r.c.x, r.c.y) }); if (seen.length === 2) break; }
      return { road: on.n, feet: best.feet, corners: seen };
    }
    /* ---- pins an officer added with the tablet ---- */
    function place(q) {
      const bad = /^(OUT|OK) hydrant (\S+)$/i.exec(q.flow || ''); if (bad) return report(q, bad[1].toUpperCase() === 'OUT', bad[2]);
      const x = Math.round((q.lng - D.from[0]) * 1e5), y = Math.round((q.lat - D.from[1]) * 1e5), said = [q.note, q.near].filter(Boolean).join('. ');
      const m = { pin: q.id, own: q.tablet, checked: !!q.checked, x, y, photo: !!q.photo, src: `Added by ${[q.by, q.tablet].filter(Boolean).join(', ') || 'a tablet'}, ${q.date}` };
      if (q.kind === 'Hydrant') { Object.assign(m, { i: q.id, t: '', ok: 1, s: 'Not known', flow: q.flow || '', notes: said, addr: q.address || '' }); D.hydrants.push(m); settle(); return m; }
      const kind = q.kind === 'Fill site' ? 'Alternative fill site' : q.kind === 'Hazard' && q.flow === 'ROAD FLOODS' ? 'Road that floods' : q.kind; /* a pin from a tablet is never a published fill site */
      Object.assign(m, { i: q.id, k: kindNo(kind), kind, no: D.items.length, t: '', n: said, a: q.address || '', d: [], p: door(q.address, x, y, 500) }); D.items.push(m); add(m.p, m); sets.forEach(([k, l]) => { if (k.includes(m.kind)) l.push(m); }); if (said) named.push({ w: norm(said), t: said.slice(0, 70), item: m, minor: 0 }); return m;
    }
    function unplace(id) { const out = l => { for (let k = l.length - 1; k >= 0; k--) if (l[k].pin === id) l.splice(k, 1); }; out(D.hydrants); out(D.items); out(reports); sets.forEach(([, l]) => out(l)); at.forEach(l => out(l)); for (let k = named.length - 1; k >= 0; k--) if (named[k].item && named[k].item.pin === id) named.splice(k, 1); settle(); }
    const pinned = () => [...D.hydrants, ...D.items, ...reports].filter(m => m.pin);

    /* ---- highways: a mile marker is as good as an address ---- */
    const SIDES = { N: 0, E: 0, S: 1, W: 1 }, highways = D.miles || [], SIDE = '(NORTH|SOUTH|EAST|WEST)(?: ?BOUND)?|([NSEW])B?';
    /* Where a mile is. side 1 is the lanes going the other way: west or south. */
    function mileSpot(h, mp, side) {
      for (const r of h.r) { const k = Math.round((mp * 10 - r.m) * 1e6) / 1e6; if (k < 0 || k > r.p.length - 1) continue; const i = Math.min(Math.floor(k), r.p.length - 2), t = k - i, q = r.q && r.q[i] && r.q[i + 1], l = side && q ? r.q : r.p; return { h, mp, side, split: !!q, x: l[i][0] + t * (l[i + 1][0] - l[i][0]), y: l[i][1] + t * (l[i + 1][1] - l[i][1]) }; }
      return null;
    }
    const mileName = m => `${m.h.n}${m.split ? ' ' + m.h.d[m.side] : ''}, mile ${m.mp.toFixed(Math.abs(m.mp * 10 - Math.round(m.mp * 10)) > 1e-6 ? 2 : 1)}`;
    /* "78 west mm 17.5", "I-78 E mile marker 17", "Route 31 mile 33", "mile 17.5", or just "78 17.5". Nothing at all means the words were not about a mile marker. */
    function milesIn(text) {
      if (!highways.length) return null; const s = String(text).toUpperCase().replace(/[^A-Z0-9.,#]+/g, ' ').trim(); let mp, rest;
      const said = /^(\d{1,3}\.\d{1,2}) ?(?:MILE ?(?:MARKER|POST)|MM)\b/.exec(s) || /\b(?:MILE ?(?:MARKER|POST)?|MM|MP|MARKER) ?#? ?(\d{1,3}(?:\.\d{1,2})?)(?![\d.]*\d)/.exec(s);
      if (said) { mp = +said[1]; rest = (s.slice(0, said.index) + ' , ' + s.slice(said.index + said[0].length)).trim(); }
      else { const m = new RegExp('^((?:[A-Z]+ ?){0,2}\\d{2,3} ?(?:' + SIDE + ')?) (\\d{1,2}\\.\\d{1,2})$').exec(s); if (!m) return null; mp = +m[m.length - 1]; rest = m[1]; }
      let h = null, side = -1; const road = new RegExp('(?<![A-Z\\d.])(?:(?:I|INTERSTATE|US|NJ|STATE|ROUTE|RT|RTE|HWY|HIGHWAY|SR) ?)*(\\d{2,3})(?: ?(?:' + SIDE + '))?(?![A-Z\\d])', 'g');
      for (const m of rest.matchAll(road)) { h = highways.find(q => q.k === m[1]); if (!h) return null; const d = (m[2] || m[3] || '')[0]; if (d && h.d.some(n => n[0] === d)) side = SIDES[d]; break; }
      const word = new RegExp('\\b(?:(NORTH|SOUTH|EAST|WEST)(?: ?BOUND)?|([NSEW])B)\\b(?! AMWELL)').exec(rest), d2 = word && (word[1] || word[2])[0]; if (side < 0 && d2 && (!h || h.d.some(n => n[0] === d2))) side = SIDES[d2];
      if (!h && rest.replace(word ? word[0] : '', '').replace(/\b(?:AT|ON|THE|NEAR)\b/g, '').replace(/[ ,.]/g, '')) return null;
      const home = D.items.find(m => m.st === 46) || { x: D.size[0] / 2, y: D.size[1] / 2 }, out = [];
      for (const q of h ? [h] : highways.filter(q => !d2 || q.d.some(n => n[0] === d2))) for (const k of [0, 1]) { if (side >= 0 && k !== side && mileSpot(q, mp, 0)?.split) continue; const m = mileSpot(q, mp, k); if (!m || k && !m.split) continue; out.push({ mile: m, title: mileName(m), rank: meters(home.x, home.y, m.x, m.y) }); }
      if (!h) out.sort((a, b) => a.rank - b.rank); out.none = h && !out.length ? `${h.n} has these miles on this map: ${h.r.map(r => `${(r.m / 10).toFixed(1)} to ${((r.m + r.p.length - 1) / 10).toFixed(1)}`).join(', ')}.` : ''; return out;
    }
    /* The mile at a spot on a highway, or nothing if it is not on one. Between two tenths, the closest point on the line. */
    function mileAt(x, y, far = 45) {
      let best = null; for (const h of highways) for (const r of h.r) for (const [k, l] of [r.p, r.q].entries()) if (l) for (let i = 1; i < l.length; i++) {
        const a = l[i - 1], b = l[i]; if (!a || !b || Math.abs(a[1] - y) > 400) continue; const dx = (b[0] - a[0]) * squeeze, dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * squeeze * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), m = meters(x, y, a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])); if (m <= far && (!best || m < best.m)) best = { h, side: k, mp: Math.round((r.m + i - 1 + t) * 10) / 100, m };
      } return best;
    }
    /* The way in, the last way out before it, and where rigs can turn around. The way in is always behind the crash, in the direction of travel. */
    let turns = null;
    function ways(m) {
      turns ||= D.items.filter(q => q.kind === 'Highway Turnaround Point').map(q => ({ q, at: mileAt(q.x, q.y, 60) })).filter(r => r.at);
      const s = m.side ? -1 : 1, x = m.h.x && m.h.x[m.side ? '-' : '+'], behind = l => l.map(([mp, exit, from]) => ({ mp, exit, from, away: (m.mp - mp) * s })).filter(r => r.away > .05).sort((a, b) => a.away - b.away), t = turns.filter(r => r.at.h === m.h).map(r => ({ name: r.q.t, co: r.q.co, mp: r.at.mp, away: (r.at.mp - m.mp) * s })).filter(r => Math.abs(r.away) <= 5).sort((a, b) => Math.abs(a.away) - Math.abs(b.away));
      return { closed: !!x, on: x ? behind(x.on) : [], off: x ? behind(x.off)[0] || null : null, turns: [t.find(r => r.away <= 0), t.find(r => r.away > 0)].filter(Boolean) };
    }

    /* ---- hydrants somebody reported bad. A report travels as a map pin, so it works with no signal and reaches every tablet. The newest report on a hydrant wins. ---- */
    const reports = [], hid = h => String(h.i || `${h.x}_${h.y}`), WHY = ['Out of service', 'Frozen', 'Blocked', 'Damaged'];
    const badPin = (h, why, note) => ({ kind: 'Hazard', flow: `${why ? 'OUT' : 'OK'} hydrant ${hid(h)}`, note: `Hydrant ${h.t || 'with no number'} ${why ? why.toUpperCase() : 'BACK IN SERVICE'}.${note ? ' ' + note : ''}`, address: (h.addr || '').split(',').slice(0, 2).join(',').replace(/^[, ]+/, ''), lat: +(D.from[1] + h.y / 1e5).toFixed(6), lng: +(D.from[0] + h.x / 1e5).toFixed(6), how: 'Hydrant report' });
    function settle() {
      for (const h of D.hydrants) if (h.bad) { h.ok = h.was.ok; h.s = h.was.s; delete h.bad; delete h.was; } if (!reports.length) return;
      const by = new Map(D.hydrants.map(h => [hid(h), h])), last = new Map();
      reports.forEach(r => { const h = by.get(r.id) || (nearest(D.hydrants, r.x, r.y, 1, 8)[0] || {}).h; if (h && !(last.has(h) && last.get(h).date > r.date)) last.set(h, r); });
      last.forEach((r, h) => { if (!r.out || !h.ok) return; h.was = { ok: h.ok, s: h.s }; h.ok = 0; h.s = r.why; h.bad = r; });
    }
    function report(q, out, id) {
      const said = new RegExp(`^Hydrant .*?\\b(${WHY.join('|')})\\.? ?(.*)$`, 'i').exec(q.note || ''), why = said ? WHY.find(w => w.toUpperCase() === said[1].toUpperCase()) : WHY[0];
      const r = { pin: q.id, own: q.tablet, checked: !!q.checked, report: true, id, out, why, note: said ? said[2] : out ? q.note || '' : '', date: q.date || '', by: [q.by, q.tablet].filter(Boolean).join(', '), x: Math.round((q.lng - D.from[0]) * 1e5), y: Math.round((q.lat - D.from[1]) * 1e5) }; reports.push(r); settle(); return r;
    }
    const badNow = () => D.hydrants.filter(h => h.bad);
    /* Every app that shows hydrants calls this with ATLAS.pins.list(). It says how many things changed. */
    function pins(list) {
      const have = new Map(pinned().map(m => [m.pin, m])), want = new Set(list.map(p => p.id)); let n = 0; for (const id of have.keys()) if (!want.has(id)) { unplace(id); n++; }
      for (const p of list) { const m = have.get(p.id); if (m && m.checked !== !!p.checked) { m.checked = !!p.checked; n++; } if (m && !m.photo && p.photo) m.photo = true; if (!m) { place(p); n++; } } return n;
    }


    /* Everything about one spot. j is an address, or -1 for a spot on the map with no address of its own. */
    function about(j, x, y) {
      if (j >= 0) { x = P.x[j]; y = P.y[j]; }
      const here = (j >= 0 && at.get(j)) || [], beside = D.items.filter(m => !here.includes(m) && !['Building/House Number', 'Mile/Road', 'Solar Panel', 'School or day care', 'Child care center', 'Senior or apartment housing', 'Old mine', 'Bridge', 'Business hazard', 'Public place', 'Underground fuel tanks', 'Possible draft spot', 'Pond or lake'].includes(m.kind)).map(m => ({ m, d: meters(x, y, m.x, m.y) })).filter(r => r.d < 60).sort((a, b) => a.d - b.d).map(r => ({ item: r.m, feet: Math.round(r.d * FEET / 10) * 10, way: compass(x, y, r.m.x, r.m.y) }));
      const f = j >= 0 && P.f[j] >= 0 ? D.facts[P.f[j]] : null;
      return { trails: trailsNear(x, y, 610, 3), parks: nearest(parks, x, y, 4, 805), signs: signs.get(j) || [], station: nearest(power, x, y, 1, 150)[0] || null, j, x, y, title: j >= 0 ? address(j) : '', town: j >= 0 ? spoken(townOf(j)) : '', units: P.u[j] || 0, landmark: P.l[j] || '', here, beside, plans: planAt.get(j) || [], zones: zonesAt(x, y), hydrants: nearest(D.hydrants.filter(h => h.ok), x, y, 3, 1610), dead: nearest(D.hydrants.filter(h => !h.ok), x, y, 3, 300), water: nearest(water, x, y, 1, 5000), area: (j >= 0 && P.a && P.a[j]) || 0,
        pond: ponds.map(p => edge(p, x, y)).filter(r => r.m < 1610).sort((a, b) => a.m - b.m)[0] || null, power: lines.map(l => edge(l, x, y)).filter(r => r.m < 92).sort((a, b) => a.m - b.m)[0] || null, flood: (flood.find(f => inShape(f, x, y)) || {}).z || '',
        landing: nearest(landing, x, y, 3, 16000), marks: nearest(marks, x, y, 2, 3300), draft: nearest(drafts, x, y, 2, 3300), limits: nearest(limits, x, y, 4, 2500), tracks: nearest(tracks, x, y, 2, 1000), people: nearest(people.filter(m => !here.includes(m)), x, y, 4, 805), tanks: nearest(tanks.filter(m => !here.includes(m)), x, y, 3, 305),
        facts: f && { exact: f[5] || '', use: f[0], stories: f[1], wall: f[2], code: f[3], year: f[4] } };
    }
    const stations = D.items.filter(m => m.kind === 'Fire house').sort((a, b) => a.st - b.st || a.t.localeCompare(b.t)), home46 = stations.find(m => m.st === 46);
    /* What the two Closest buttons choose from. Not airports, not anything marked out of service, not anything the list disagrees with itself about. */
    /* L: landing zones. F: PUBLISHED fill sites only. A: the alternatives, never mixed in with the published ones. Big lakes are left out of A, because the pin is in the middle of the water. */
    const spots = t => D.items.filter(m => (t === 'L' ? ['Helicopter Landing Zone'] : t === 'F' ? ['Published fill site'] : ['Alternative fill site', 'Possible draft spot']).includes(m.kind)).filter(m => !DRY.test(m.t + m.n) && (t === 'A' || !(m.site && m.site.ask) && !(m.co && !m.site)));
    const reach = (x, y) => { const f = D.far || [0, 0, ...D.size]; return x >= f[0] && y >= f[1] && x <= f[2] && y <= f[3]; };
    return { milesIn, mileAt, mileSpot, mileName, ways, pins, badPin, badNow, WHY, spots, reach, stations, home46, inside, trails, trailsNear, edge, place, unplace, pinned, streets, cross, ponds, lines, flood, chain, D, N, squeeze, meters, compass, door, search, exact, about, closest, address, townOf: j => spoken(townOf(j)), known, zonesAt, nearest, rows, names, at };
  }

  /* A document is stored as one file: how many pages, how long each one is, then the pages as pictures. */
  function pages(buf) { const v = new DataView(buf), n = v.getUint32(0, true), out = []; let at = 4 + n * 4; for (let k = 0; k < n; k++) { const len = v.getUint32(4 + k * 4, true); out.push(new Blob([new Uint8Array(buf, at, len)], { type: 'image/jpeg' })); at += len; } return out; }
  /* Hydrant colors follow NFPA 291: blue 1,500 and up, green 1,000 to 1,499, orange 500 to 999, red under 500. */
  function flow(h) { const m = /(\d[\d,]*)/.exec(h.flow || ''), n = m ? +m[1].replace(/,/g, '') : NaN; if (!h.ok) return 'dead'; if (isNaN(n)) return 'none'; if (/less|under|below|</i.test(h.flow)) return n <= 500 ? 'red' : n <= 1000 ? 'orange' : 'green'; return n >= 1500 ? 'blue' : n >= 1000 ? 'green' : n >= 500 ? 'orange' : 'red'; }
  /* A location typed or pasted the way a dispatcher, a phone, a helicopter or a search team gives it. This part of the world is always north and west, so a missing minus sign does not matter. */
  function coords(text) {
    const s = String(text || '').trim(), ok = (a, b) => { a = Math.abs(a); b = Math.abs(b); if (a > 60 && b < 60) [a, b] = [b, a]; return a > 38 && a < 42.5 && b > 72 && b < 77 ? { lat: a, lng: -b } : null; };
    const link = /(?:^|[^\d.])((?:3[89]|4[0-2])\.\d{3,})\s*(?:,|%2C)\s*\+?(-7[2-6]\.\d{3,})/i.exec(s); if (link) return ok(+link[1], +link[2]);
    const grid = /^(?:18\s*T\s*)?([S-Z])([A-HJ-NP-V])\s*(\d[\d\s]*)$/i.exec(s); if (grid) { const d = grid[3].replace(/\s/g, ''), n = d.length / 2; if (n % 1 || n < 2 || n > 5) return null; const k = 10 ** (5 - n), row = 'FGHJKLMNPQRSTUVABCDE'.indexOf(grid[2].toUpperCase()); return metric(('STUVWXYZ'.indexOf(grid[1].toUpperCase()) + 1) * 1e5 + (+d.slice(0, n) + .5) * k, 4e6 + row * 1e5 + (+d.slice(n) + .5) * k); }
    const utm = /^18\s*[TN]?\s*(\d{6})(?:\.\d+)?\s*M?\s*E?[\s,]+(4\d{6})(?:\.\d+)?\s*M?\s*N?$/i.exec(s); if (utm) return metric(+utm[1], +utm[2]);
    if (/[^\d\s.,;:'"\u00b0\u00ba\u2032\u2033\u2018\u2019\u201c\u201d+\-\u2212NSEWLATONGIUDEMRC]/i.test(s) || /[A-Z]{2}/i.test(s.replace(/\b(LAT|LATITUDE|LON|LONG|LONGITUDE|DEG|DEGREES|MIN|SEC)\b/gi, ''))) return null;
    const n = s.match(/\d+(?:\.\d+)?/g) || [], v = n.map(Number), deg = (d, m = 0, c = 0) => m <= 60 && c <= 60 ? d + m / 60 + c / 3600 : NaN, packed = q => { const m = /^(\d{2,3}?)(\d{2}\.\d+|\d{4}(?:\.\d+)?)$/.exec(q); return m ? m[2].includes('.') && m[2].indexOf('.') === 2 ? deg(+m[1], +m[2]) : deg(+m[1], +m[2].slice(0, 2), +m[2].slice(2)) : NaN; };
    if (n.length === 2) return n.every(q => /\.\d{3,}$/.test(q)) && v[0] < 180 && v[1] < 180 ? ok(v[0], v[1]) : v.every(q => q > 2000) ? ok(packed(n[0].replace(/^0/, '')), packed(n[1].replace(/^0/, ''))) : null;
    if (n.length === 4 && n[1].includes('.') && n[3].includes('.')) return ok(deg(v[0], v[1]), deg(v[2], v[3]));
    if (n.length === 6) return ok(deg(v[0], v[1], v[2]), deg(v[3], v[4], v[5])); return null;
  }
  /* Meters on the military grid (UTM zone 18) into latitude and longitude. */
  function metric(east, north) {
    const a = 6378137, f = 1 / 298.257223563, k = .9996, e = f * (2 - f), q = e / (1 - e), r = Math.sqrt(1 - e), n = (1 - r) / (1 + r), u = north / k / (a * (1 - e / 4 - 3 * e * e / 64 - 5 * e ** 3 / 256));
    const p = u + (1.5 * n - 27 * n ** 3 / 32) * Math.sin(2 * u) + (21 * n * n / 16 - 55 * n ** 4 / 32) * Math.sin(4 * u) + 151 * n ** 3 / 96 * Math.sin(6 * u) + 1097 * n ** 4 / 512 * Math.sin(8 * u);
    const s = Math.sin(p), c = q * Math.cos(p) ** 2, t = Math.tan(p) ** 2, v = a / Math.sqrt(1 - e * s * s), w = a * (1 - e) / (1 - e * s * s) ** 1.5, d = (east - 5e5) / (v * k), R = 180 / Math.PI;
    const lat = p - v * Math.tan(p) / w * (d * d / 2 - (5 + 3 * t + 10 * c - 4 * c * c - 9 * q) * d ** 4 / 24 + (61 + 90 * t + 298 * c + 45 * t * t - 252 * q - 3 * c * c) * d ** 6 / 720), lng = (d - (1 + 2 * t + c) * d ** 3 / 6 + (5 - 2 * c + 28 * t - 3 * c * c + 8 * q + 24 * t * t) * d ** 5 / 120) / Math.cos(p);
    return lat * R > 38 && lat * R < 42.5 ? { lat: lat * R, lng: lng * R - 75 } : null;
  }
  return { open, DRY, MAYBE, coords, norm, split, pages, flow, YARD, FEET };
})();
