/* THE ONE ATLAS MAP. Every app that shows a map opens it from here, so they can never differ.
   This file alone reads the map data, holds the list of layers and symbols, the views, the shared pins and the choices, and swaps new data in.
   An app may add its own drawing on top, and choose which layers it starts with. It may not keep its own layer list, symbol or map fact: tools/build.mjs stops a publish that tries.
   Owner: the 02 Sync (Recon) chat, once 1.22.0 is live. The rule is in "ATLAS 46 One Map rule". */
'use strict';
self.ATLASMAP = (() => {
  const memory = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* only a convenience */ } } };
  const json = b => JSON.parse(new TextDecoder().decode(b)), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  /* ---- how everything looks: which layer it is in, its letters, shape and color, and which part of a card it belongs in ---- */
  const Y = '#ffd23e', O = '#ff9a2e', R = '#ff4b4b', B = '#409cff', G = '#35c45f', W = '#f4f7f8', V = '#c79bff', LZ = '#d8201f';
  const KIND = {
    'Knox Box': ['access', 'K', 'square', Y, 'in'], 'Fire Alarm Control Panel': ['access', 'FA', 'square', R, 'in'], 'Locked Access Point': ['access', 'L', 'square', Y, 'in'], 'AED Location': ['access', 'AED', 'square', G, 'in'],
    'FDC': ['access', 'FDC', 'square', R, 'water'], 'Standpipe Connection': ['access', 'SP', 'square', R, 'water'], 'Sprinkler Valve Room': ['access', 'SV', 'square', R, 'water'], 'Gas Shutoff Valve': ['access', 'GAS', 'square', Y, 'in'],
    'Floor and Roof Truss Construction': ['hazard', 'FR', 'triangle', O, 'warn'], 'Roof Truss Construction': ['hazard', 'R', 'triangle', O, 'warn'], 'General Warning': ['hazard', '!', 'triangle', O, 'warn'], 'Danger': ['hazard', '!', 'triangle', R, 'warn'], 'Hazard': ['hazard', '!', 'triangle', R, 'warn'], 'Do Not Enter': ['hazard', 'X', 'triangle', R, 'warn'], 'Enter With Caution': ['hazard', '!', 'triangle', O, 'warn'], 'Road/Bridge Weight Restriction': ['limits', 'WT', 'triangle', R, 'warn'], 'Bridge Height Restriction': ['limits', 'HT', 'triangle', R, 'warn'], 'Road/Bridge Closure': ['limits', 'X', 'triangle', R, 'warn'], 'Tower Site': ['hazard', 'T', 'triangle', Y, 'other'], 'Railroad Crossing': ['rails', 'RR', 'triangle', Y, 'other'],
    'Solar Panel': ['solar', 'S', 'circle', V, 'warn'], 'Published fill site': ['water', 'F', 'tower', B, 'water'], 'Foam monitor or connection': ['access', 'FM', 'square', R, 'water'], 'Alternative fill site': ['alt', '?', 'tower', W, 'water'], 'Possible draft spot': ['alt', '?', 'tower', W, 'draft'], 'Pond or lake': ['alt', '?', 'tower', W, 'draft'], 'Airport or heliport': ['landing', 'H', 'circle', LZ, 'other', '#fff'], 'Boat Launch Point': ['trails', 'BL', 'circle', B, 'other'],
    'Helicopter Landing Zone': ['landing', 'H', 'circle', LZ, 'other', '#fff'], 'Highway Turnaround Point': ['landing', 'U', 'square', G, 'other'],
    'Electric substation': ['hazard', 'E', 'triangle', R, 'warn'], 'Highway exit': ['numbers', 'EX', 'circle', '#9fb0ba', 'other'], 'Chemicals on site': ['tanks', 'CH', 'square', O, 'tank'], 'Gate': ['sites', 'G', 'square', '#5ad1c8', 'other'], 'Radio or cell tower': ['sites', 'T', 'triangle', '#5ad1c8', 'other'], 'EV charging': ['sites', 'EV', 'square', '#5ad1c8', 'tank'], 'Propane fuel station': ['tanks', 'LP', 'square', O, 'tank'], 'Fire house': ['stations', 'FD', 'square', R, 'other'],
    'Road that floods': ['wet', '~', 'triangle', B, 'warn'],
    'Emergency access road': ['ways', 'EA', 'square', R, 'other', '#fff'],
    'Park access': ['trails', 'PK', 'square', '#7be08f', 'trail'], 'Something else': ['plans', 'i', 'square', W, 'other'],
    'Electrical Panel Shutoff': ['access', 'E', 'square', Y, 'in'], 'Main Electrical Room Location': ['access', 'E', 'square', Y, 'in'], 'EMS Station': ['plans', 'EMS', 'square', W, 'other'],
    'Pre-Plans': ['preplans', 'P', 'square', W, 'other'], 'School': ['plans', 'SC', 'square', W, 'other'], 'Hospital/Medical Facility': ['plans', 'HO', 'square', W, 'other'], 'Fire Station': ['plans', 'FS', 'square', W, 'other'],
    'Underground fuel tanks': ['tanks', 'UT', 'square', O, 'tank'], 'Weight or height limit': ['limits', 'X', 'triangle', R, 'warn'], 'Railroad crossing ID': ['rails', 'RR', 'triangle', Y, 'other'], 'School or day care': ['plans', 'SC', 'square', W, 'life'], 'Nursing home': ['plans', 'NH', 'square', W, 'life'], 'Child care center': ['plans', 'CC', 'square', W, 'life'], 'Senior or apartment housing': ['plans', 'SH', 'square', W, 'life'],
    'Battery storage site': ['tanks', 'BT', 'square', R, 'warn'], 'Solar field': ['solar', 'SF', 'circle', V, 'warn'], 'Power plant': ['tanks', 'PP', 'square', O, 'warn'], 'Dam': ['hazard', 'D', 'triangle', B, 'warn'], 'Old mine': ['hazard', 'M', 'triangle', '#c9a27a', 'warn'], 'Quarry or mill': ['hazard', 'Q', 'triangle', '#c9a27a', 'warn'], 'Bridge': ['bridges', 'BR', 'square', '#9fb0ba', 'other'], 'Business hazard': ['tanks', '!', 'square', O, 'tank'], 'Public place': ['plans', 'PP', 'square', W, 'life'],
    'Building/House Number': ['numbers', '#', 'circle', '#9fb0ba', 'other'], 'Mile/Road': ['numbers', 'M', 'circle', '#9fb0ba', 'other'] };
  const FLOW = { blue: B, green: G, orange: O, red: R, none: W, dead: '#8a8f93' };
  /* What a crew asks for most comes first under Show. The rest is under More, sorted by what it is about. Every layer is in one or the other: tests/plans.py checks. A new layer starts off. */
  const QUICK = ['hydrants', 'water', 'access', 'hazard', 'preplans', 'landing', 'boxes', 'lines'], SHORT = { water: 'Fill Sites', access: 'Knox, FDC', hazard: 'Hazards', boxes: 'Box Map', lines: 'Flood Zones', alt: 'Ponds, Not Published', gas: 'Gas Lines', rails: 'Railroads', tanks: 'Tanks, Chemicals', solar: 'Solar Panels', plans: 'Schools, Public', sites: 'Gates, Towers', trails: 'Trails, Parks', numbers: 'House, Road Notes' };
  const MORE = [['Dangers', ['limits', 'wet', 'gas', 'power', 'rails', 'tanks', 'solar']], ['Places', ['ways', 'alt', 'bridges', 'plans', 'stations', 'sites', 'trails', 'numbers']]];
  /* Lines that are on to start with. They can be turned off under More. */
  const USUAL = ['rails'];
  const LAYERS = [['hydrants', 'Hydrants', '', 'drop', B], ['access', 'Knox, FDC, alarm', 'K', 'square', Y], ['hazard', 'Hazards, truss, dams, mines', '!', 'triangle', O], ['solar', 'Solar panels', 'S', 'circle', V], ['water', 'Published Fill Sites', '', 'tower', B], ['alt', 'Alternative Fill Sites, ponds (not published)', '', 'tower', W], ['limits', 'Bridge Limits', 'X', 'triangle', R], ['gas', 'Major gas lines', 'G', 'square', Y], ['rails', 'Railroads & crossings', 'RR', 'triangle', Y], ['bridges', 'All Bridges', 'BR', 'square', '#9fb0ba'], ['preplans', 'Preplans', 'P', 'square', W], ['plans', 'Schools, public places', 'SC', 'square', W], ['tanks', 'Tanks, chemicals, business hazards', 'UT', 'square', O], ['power', 'Power Lines', 'PL', 'square', '#d24bff'], ['lines', 'Flood Zones', '~', 'square', '#409cff'], ['wet', 'Roads That Flood', '~', 'triangle', B], ['ways', 'Access Roads', 'EA', 'square', '#5ad1c8'], ['landing', 'Landing Zones', 'H', 'circle', LZ, '#fff'], ['boxes', 'Box Map', '46', 'square', R], ['numbers', 'House and road notes', '#', 'circle', '#9fb0ba'], ['trails', 'Trails, park access', 'T', 'circle', '#7be08f'], ['sites', 'Gates, towers, EV charging', 'EV', 'square', '#5ad1c8'], ['stations', 'Fire Houses', 'FD', 'square', R]];
  const kindOf = m => KIND[m.kind] || ['hazard', '!', 'triangle', O, 'other'];
  const group = m => m.kind ? m.kind === 'Pre-Plans' && !m.d.length ? 'plans' : kindOf(m)[0] : 'hydrants';
  const symbol = m => { if (!m.kind) { const f = PLANS.flow(m); return { shape: 'drop', fill: f === 'dead' ? FLOW.dead : B, dot: f === 'dead' || f === 'none' ? '' : FLOW[f], cross: f === 'dead' }; } const k = kindOf(m); return { text: m.st ? String(m.st) : k[1], shape: k[2], fill: k[3], ink: k[5], cross: k[2] === 'tower' && PLANS.DRY.test(m.t + m.n) }; };
  const VIEWS = [['map', 'Map', 'Streets, buildings and house numbers'], ['sat', 'Satellite', 'The photo alone'], ['hybrid', 'Hybrid', 'The photo with roads and names'], ['topo', 'Topographic', 'Hills, slopes and heights']];

  /* ---- what is picked. Kept once on this tablet, for every app. An app that asks for its own start does not change what was picked elsewhere. ---- */
  /* Gas lines start off (Jason, 1 January 2027). A tablet that still has them on from before loses them once. After that the choice is the officer's. */
  const gasOff = v => { if (memory.get('atlas46-gasoff') === '1') return v; memory.set('atlas46-gasoff', '1'); const w = v.split(' ').filter(k => k !== 'gas').join(' ') || 'none'; if (memory.get(SHOW)) memory.set(SHOW, w); return w; };
  const SHOW = 'atlas46-show4', picked = () => { const v = memory.get(SHOW); if (v) return gasOff(v); const was = memory.get('atlas46-show3'); return gasOff(was ? was === 'none' ? was : was + ' limits' : (memory.get('atlas46-show2') || 'hydrants') + ' rails limits'); };
  const words = v => v.split(' ').filter(k => LAYERS.some(l => l[0] === k)), on = new Set(words(picked()).filter(k => k !== 'lines')) /* Flood Zones always start off: they are rarely needed, and one tap away (Jason, 1 January 2027) */, watchers = new Set();
  let own = false, view = 'map', canPhoto = false, canTopo = false, land = null, lines = null;
  const changed = () => { if (!own) memory.set(SHOW, [...on].join(' ') || 'none'); if (map) map.layers(on); watchers.forEach(f => f()); };
  const layers = { list: LAYERS.map(l => l[0]), quick: QUICK, more: MORE, usual: USUAL, on, has: id => on.has(id), add: id => { if (!on.has(id)) { on.add(id); changed(); } }, flip: id => { on.has(id) ? on.delete(id) : on.add(id); changed(); }, set: l => { on.clear(); l.forEach(k => on.add(k)); changed(); }, watch: f => { watchers.add(f); f(); },
    /* a button for one layer, with its symbol */
    button(id, short) { const [, name, t, shape, color, ink] = LAYERS.find(l => l[0] === id), b = el('button'), k = el('span', 'key ' + shape, t.slice(0, 2)); k.style.background = color; if (ink) k.style.color = ink; b.append(k, short ? SHORT[id] || name : name); b.dataset.layer = id; b.setAttribute('aria-pressed', on.has(id)); b.onclick = () => layers.flip(id); return b; } };

  /* ---- a file that will not open is thrown out and a fresh copy is fetched, for every app. Once an hour for each file, so a file that is bad at the source can never make a screen open over and over.
     When the screen could not open without it, the screen opens again by itself once the fresh copy is here. ---- */
  async function mend(name) {
    const k = 'atlas46-mend-' + name; try { if (Date.now() - Number(sessionStorage.getItem(k)) < 36e5) return; sessionStorage.setItem(k, Date.now()); } catch { return; }
    try { await ATLAS.plans.again([name]); if (!navigator.onLine) return; await ATLAS.plans.refresh(); if (['index.json', 'map.json'].includes(name) && await ATLAS.plans.file(name)) location.reload(); } catch (err) { console.error(err); }
  }
  async function read(name) { const b = await ATLAS.plans.file(name); if (!b) return null; try { return json(b); } catch (err) { mend(name); throw err; } }

  /* ---- the data: one reading of it for each screen ---- */
  let reading = null, book = null, stamp = '', map = null, mine = {}, drawing = null;
  /* The directory with the public data and the shared pins joined in. Null when it is not on this tablet. A damaged file throws. */
  const sorted = s => (s || '').split(',').sort().join(); /* the files can arrive in any order: the same files are the same map */
  const open1 = () => reading ||= (async () => {
    const s = await ATLAS.plans.status(), [a, more] = await Promise.all([read('index.json'), read('open.json').catch(() => null)]); /* without the public data the rest still opens */ if (!a) { reading = null; return null; }
    const b = PLANS.join(a, more); b.pins(await ATLAS.pins.list()); stamp = sorted(s.stamp); book = b; return b;
  })().catch(e => { reading = null; throw e; });
  /* Eight letters that are the same on every screen and tablet with the same map data. */
  const print = () => { let a = 0x811c9dc5, b = 0x1000193; for (let i = 0; i < stamp.length; i++) { a = Math.imul(a ^ stamp.charCodeAt(i), 16777619); b = Math.imul(b ^ stamp.charCodeAt(i), 2246822519); } return ((a >>> 0).toString(16).padStart(8, '0').slice(0, 4) + (b >>> 0).toString(16).padStart(8, '0').slice(0, 4)).toUpperCase(); };
  const long = d => { const [y, m, k] = d.split('-').map(Number); return new Date(y, m - 1, k).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); };
  const version = () => book ? `Map data ${long(book.D.made.slice(0, 10))}, ${print()}` : '';

  /* ---- the preplans on file: one entry for each building that has a plan, a drawing or a place in the complexes list. Every app uses this one list, and the map marks it. ---- */
  const where = j => `${book.address(j)}, ${book.townOf(j)}`, neat = s => s.replace(/BUIDLING/gi, 'BUILDING').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  /* Names typed all in capitals are easier to read in title case. */
  const cased = s => (/[a-z]/.test(s) ? s : s.replace(/[A-Z']+/g, w => /^(RTK|FDC|NJ|US)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())).replace(/\bMc([a-z])/g, (m, c) => 'Mc' + c.toUpperCase());
  /* The name on a drawing, without the words that only say it is a drawing. */
  const drawn = m => { const t = neat(m.t || '').replace(/\b(RTK|SITE MASTER|SITE|BUILDING|PROPERTY|FLOOR|PLAN|LAYOUT|STREET|KNOX BOX KEY MECHANISM|INM?FORMATION)\b|&(?=\s*(PROPERTY|$))/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s&]+|[\s&]+$/g, ''); return /[A-Za-z]{4}|[A-Za-z]+ \d/.test(t) && !/^(Located|Floors? \d|Map of Buildings|Knox Box)/i.test(t) ? t : ''; };
  /* With nothing else to go by, the name on the document itself: "Costco Layout (dated December 2018)" is Costco. "School Layout" names nothing. */
  const onPaper = m => { for (const [l] of m.d) { const t = neat(l.replace(/\(.*?\)/g, ' ').replace(/\b(RTK|LAYOUT|INF|INFO|PREPLAN|PLANS?|FLOOR|MAP OF|STREET(?= LAYOUT)|20\d\d)\b/gi, ' ')); if (/[a-z]{3}/i.test(t) && !/^\d/.test(t) && !/^(school|building|bldg|hazmat( area)?|front.*|rear.*|garage.*|site|map|contacts?|knox box.*|floors?\b.*|alarm zones?.*|hydrant.*)$/i.test(t)) return t.length > 4 && !/[a-z]{2}/.test(t) ? t.replace(/[A-Z]+('s)?/g, w => w[0] + w.slice(1).toLowerCase()) : t; } return ''; };
  function nameOf(j) {
    const a = book.about(j), known = ['School or day care', 'Nursing home', 'Child care center', 'School'].map(k => a.here.find(m => m.kind === k && m.t && m.t !== k)).find(Boolean), sheet = a.here.filter(m => m.kind === 'Pre-Plans').map(drawn).find(Boolean);
    return a.plans.length ? a.plans[0].name : known ? cased(known.t) : sheet ? cased(sheet) : a.landmark || '';
  }
  /* A drawing pinned with no street address goes with the address close by whose notes give the same name. */
  function sameName(m) { const n = PLANS.norm(drawn(m)); if (n.length < 10 || !n.includes(' ')) return -1; const q = book.D.items.filter(i => i !== m && i.p >= 0 && book.meters(i.x, i.y, m.x, m.y) < 800 && PLANS.norm(`${i.t} ${i.n}`).includes(n)).sort((p, r) => book.meters(p.x, p.y, m.x, m.y) - book.meters(r.x, r.y, m.x, m.y))[0]; return q ? q.p : -1; }
  function gather(groups) {
    const by = new Map(), at = j => { if (!by.has(j)) by.set(j, { id: String(j), j, name: nameOf(j), addr: where(j), docs: [], plans: [] }); return by.get(j); };
    for (const p of book.D.plans) if (p.p >= 0) at(p.p).plans.push(p);
    for (const m of book.D.items) if (m.kind === 'Pre-Plans' && m.d.length) {
      /* A layout with no street address keeps the name it has on the company map. */
      const j = m.p >= 0 ? m.p : sameName(m); if (j >= 0) { const b = at(j); b.docs.push(m); b.name ||= cased(drawn(m)) || onPaper(m); } else by.set('m' + m.no, { id: 'm' + m.no, j: -1, name: cased(drawn(m)) || onPaper(m) || ((t, a) => t.length > 60 ? `Near ${a}` : t || a)(cased(neat(m.t || m.n)), (m.a || '').split(',')[0]), addr: '', docs: [m], plans: [] });
    }
    /* Housing complexes: many buildings, one entry. The list comes from the company Drive. Everything the map has on their streets comes up together. */
    for (const g of groups) { const j = book.door(g.a); if (j < 0) continue; const on = new Set(g.s.map(PLANS.norm)), P = book.D.places; const here = book.D.items.filter(m => m.p === j || m.p >= 0 && on.has(PLANS.norm(book.D.streets[P.s[m.p]]))), plugs = g.h ? book.D.hydrants.filter(h => (h.notes || '').toUpperCase().includes(g.h)) : []; if (!here.length && !plugs.length) continue; Object.assign(at(j), { name: g.name, here, plugs, on }); }
    return [...by.values()].map(b => ({ ...b, title: b.name || b.addr.split(',')[0], find: PLANS.norm([b.name, b.addr, ...b.docs.map(m => `${m.t} ${m.n} ${m.d.map(d => d[0]).join(' ')}`)].filter(Boolean).join(' ')) })).sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true, sensitivity: 'base' }));
  }
  let filed = null, filing = null; const files = () => filing ||= (async () => {
    const b = await open1(); if (!b) { filing = null; return null; } const l = gather(await read('complexes.json').catch(() => null) || []); l.forEach(q => { const m = q.docs[0]; q.x = m ? m.x : b.D.places.x[q.j]; q.y = m ? m.y : b.D.places.y[q.j]; }); return filed = l;
  })();
  /* The entry for an address, a house in a complex, or a pin with no address. Null when there is none, or when the list is not read yet. */
  const fileAt = (j, m) => filed && (j >= 0 && (filed.find(q => q.j === j) || filed.find(q => q.on && q.on.has(PLANS.norm(book.D.streets[book.D.places.s[j]])))) || m && filed.find(q => q.docs.includes(m))) || null;

  /* ---- photos. A file holds many squares, so the last few files stay open. ---- */
  const packs = new Map();
  async function picture([name, from, size]) {
    let p = packs.get(name); if (p) packs.delete(name); else p = ATLAS.plans.file(name); packs.set(name, p); if (packs.size > 5) packs.delete(packs.keys().next().value);
    const b = await p.catch(() => null); if (!b) packs.delete(name); return b ? new Blob([new Uint8Array(b, from, size)], { type: 'image/webp' }) : null;
  }
  async function photos() {
    const names = new Set((await ATLAS.plans.status()).names), t = {}; canTopo = TOPO.can() && names.has('heights.bin'); const a = await read('photos.json'); if (!a) return;
    for (const n in a.t) { const m = new Map(); a.t[n].forEach(([i, j, p, o, z]) => { if (names.has(a.files[p])) m.set(i + '_' + j, [a.files[p], o, z]); }); if (m.size || !'wo'.includes(n)) t[n] = m; } if (!t.w || !t.o) { delete t.w; delete t.o; }
    map.air({ year: a.year, old: a.old, dx: a.dx, dy: a.dy, span: { b: .5, a: 1, h: 2, c: 4, w: 4, o: 32 }, t }); canPhoto = Object.values(t).some(q => q.size);
  }
  /* Gas lines, tracks and crossings. */
  async function wires() { const q = await read('lines.json'); if (!q) return; const L = (list, get) => list.map(r => ({ ...get(r), r: [book.chain(r[r.length - 1])] })); lines = { power: q.power ? L(q.power, r => ({ n: r[0], volts: r[1], under: r[2] })) : null, powerDate: q.powerDate || '', gas: L(q.gas, r => ({ n: r[0], tel: r[1], sure: typeof r[2] === 'number' ? r[2] : 500 })), rail: L(q.rail, r => ({ n: r[0], line: r[1], main: r[2] })), cross: q.cross.map(c => ({ id: c[0], road: c[1], mile: c[2], who: c[3], tel: c[4], tel2: c[5], mph: c[6], x: c[7], y: c[8] })) }; map.wires(lines); }

  /* ---- views ---- */
  const can = v => v === 'map' || (v === 'topo' ? canTopo : canPhoto), viewers = new Set();
  async function setView(v, keep) {
    if (!can(v)) v = 'map'; if (v === 'topo' && !land) { try { land = await TOPO.open(await ATLAS.plans.file('heights.bin')); map.topo(land); } catch (err) { console.error(err); mend('heights.bin'); canTopo = false; v = 'map'; if (mine.say) mine.say('The hills could not be opened on this tablet.'); } }
    view = v; if (!keep) memory.set('atlas46-view', v); map.view(v); viewers.forEach(f => f(v));
  }
  const views = { get now() { return view; }, get any() { return canPhoto || canTopo; }, set: v => setView(v, !!(mine.start && mine.start.view)), watch: f => { viewers.add(f); f(view); },
    /* one button for each view this tablet can show */
    buttons: then => VIEWS.filter(([id]) => can(id)).map(([id, name, what]) => { const b = el('button', '', name); b.append(el('small', '', what)); b.dataset.view = id; b.setAttribute('aria-pressed', id === view); b.onclick = () => { if (then) then(id); views.set(id); }; return b; }) };
  const sunny = () => memory.get('atlas46-sun') === '1', suns = new Set(), sun = { get on() { return sunny(); }, flip() { memory.set('atlas46-sun', sunny() ? '' : '1'); map.sun(sunny()); suns.forEach(f => f(sunny())); }, watch: f => { suns.add(f); f(sunny()); } };

  /* ---- an app's own pins on top: [{ x, y, name, age, old, wait }] ---- */
  let pins = [];
  function top(g, sx, sy, m) {
    for (const p of pins) { const x = sx(p.x), y = sy(p.y); if (x < -60 || y < -60) continue; g.globalAlpha = p.old ? .55 : 1; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fillStyle = p.color || '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0b0f12'; if (p.wait) g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]); const t = [p.name, p.age].filter(Boolean).join(', '); if (t) { g.font = '700 16px Barlow,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeText(t, x, y + 25); g.fillStyle = '#fff'; g.fillText(t, x, y + 25); } g.globalAlpha = 1; }
    if (mine.draw) mine.draw(g, sx, sy, m);
  }
  function tap(x, y, hits, m) { const own1 = pins.map(p => [Math.hypot(...map.spot(p.x, p.y).map((v, i) => v - map.spot(x, y)[i])), p]).filter(q => q[0] < 30).sort((a, b) => a[0] - b[0])[0]; if (mine.tap) mine.tap(x, y, hits, m, own1 ? own1[1] : null); }

  /* ---- open the map on a canvas. Null when the data is not on this tablet.
     mine: { tap(x, y, hits, m, myPin), moved(), draw(g, sx, sy, m), quiet(), say(text), shown(map), bounds: [x0, y0, x1, y1], start: { layers: [], view: '' } } ---- */
  let opening = null; const open = (canvas, how = {}) => opening ||= build(canvas, how).then(m => { if (!m) opening = null; return m; }, e => { opening = map = null; throw e; });
  async function build(canvas, how) {
    const [b, m] = await Promise.all([open1(), read('map.json')]); if (!b || !m) return null; mine = how; drawing = m; book.streets(drawing); if (mine.start && mine.start.layers) { own = true; on.clear(); mine.start.layers.forEach(k => on.add(k)); }
    const p = PlanMap(canvas, book, drawing, { group, symbol, tap, picture, top, moved: () => mine.moved && mine.moved() });
    map = Object.assign(p, { book, drawing, views, layersOn: layers, sunlight: sun, version, lines: () => lines, land: () => land, mine: l => { pins = l; p.draw(); }, locate });
    const D = book.D, h = D.hydrants.filter(q => !q.src && !q.co), all = h.length ? h : D.hydrants, X = all.map(q => q.x), Y = all.map(q => q.y); if (mine.bounds) p.start(...mine.bounds(book)); else if (all.length) p.start(Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)); /* open on the district, not on all five miles around it */
    if (mine.shown) mine.shown(map); p.sun(sunny()); p.fit(); p.layers(on); watchers.forEach(f => f()); const back = left(); if (back) { p.go(back.x, back.y, back.m); map.swapped = true; }
    await wires().catch(e => console.error(e)); await photos().catch(e => console.error(e)); await files().then(l => p.marks((l || []).filter(q => !q.docs.length).map(q => ({ kind: 'Pre-Plans', t: q.title, n: '', a: q.addr, d: [1], p: q.j, x: q.x, y: q.y, file: true })))).catch(e => console.error(e)); await setView((mine.start && mine.start.view) || memory.get('atlas46-view') || (memory.get('atlas46-photo') === '1' ? 'hybrid' : 'map'), true); document.fonts.ready.then(() => p.draw()); return map;
  }

  /* ---- My Location. The rules for good and rough positions are in gps.js. ---- */
  function locate({ step = () => {}, good = () => {}, end = () => {} } = {}) {
    return GPS.start({ step, end, good: p => { const x = (p.lng - book.D.from[0]) * 1e5, y = (p.lat - book.D.from[1]) * 1e5; if (!book.reach(x, y)) return end('This tablet is outside the area on this map.'); map.me({ x, y, far: p.acc }); good({ x, y, far: p.acc }); } });
  }

  /* ---- new data. Pins go in at once. A new map waits for a quiet moment, then the screen opens again in the same place. ---- */
  const HERE = 'atlas46-spot'; let waiting = false, timer = 0, touched = 0; for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { touched = Date.now(); }, true);
  function left() { try { const v = JSON.parse(sessionStorage.getItem(HERE)); sessionStorage.removeItem(HERE); return v && v.at === location.pathname && Date.now() - v.t < 60000 ? v : null; } catch { return null; } }
  function swap() {
    clearTimeout(timer); if (!waiting) return; if (mine.quiet && !mine.quiet() || Date.now() - touched < 20000) { timer = setTimeout(swap, 1500); return; }
    if (map) { const s = map.state(); try { sessionStorage.setItem(HERE, JSON.stringify({ at: location.pathname, t: Date.now(), x: s.cx, y: s.cy, m: s.m })); } catch { /* opens on the whole district */ } } location.reload();
  }
  /* Call this each time ATLAS reports a change. True when a pin changed. */
  async function check() {
    if (!book) return false; const moved = book.pins(await ATLAS.pins.list()); if (moved) { if (map) map.draw(); watchers.forEach(f => f()); } /* a pin can bring its switch with it */ const s = await ATLAS.plans.status(); waiting = !!s.stamp && !s.busy && sorted(s.stamp) !== stamp; swap(); return !!moved;
  }
  /* A choice made on another open screen shows here too. */
  addEventListener('storage', e => { if (e.key === SHOW && !own) { on.clear(); words(picked()).forEach(k => on.add(k)); if (map) map.layers(on); watchers.forEach(f => f()); } if (!map) return; if (e.key === 'atlas46-sun') { map.sun(sunny()); suns.forEach(f => f(sunny())); } if (e.key === 'atlas46-view' && !(mine.start && mine.start.view)) setView(memory.get('atlas46-view') || 'map', true); });
  /* A file that will not open is thrown out, so the next check brings a fresh one. */
  const again = () => ATLAS.plans.again(['index.json', 'map.json']);
  /* How high the ground is, for an app that is not drawing hills: (await ATLASMAP.ground()).at(x, y), in feet. Null when this tablet does not have the heights yet. */
  let low = null; const ground = () => low = low || (async () => { try { if (land) return land; const f = await ATLAS.plans.file('heights.bin'); return f ? await TOPO.open(f) : null; } catch (err) { console.error(err); return null; } })().then(l => { if (!l) low = null; return l; });

  return { open, again, mend, ground, book: how => { if (how) mine = { ...how, ...mine }; return open1(); }, check, layers, views, sun, kindOf, version, print, files, fileAt, neat, nameOf };
})();
