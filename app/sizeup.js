/* ATLAS SizeUp: type an address and everything ATLAS knows about it is on one screen. The map, the search and every answer come from Recon's own files, so the two can never say different things. This file is only the bar of buttons and what each one shows.
   Needs no internet. Recommended only. The officer decides. */
'use strict';
self.SIZEUP = (() => {
  const TABS = [['size', 'Size-Up'], ['hose', 'Hose Lay'], ['stage', 'Staging'], ['ways', 'Ways In'], ['water', 'Water'], ['lz', 'Landing Zone'], ['plan', 'Preplan']];
  let at = null, tab = '', said = {}, turn = 0, kept = null, added = [];
  const nameIt = () => at.a.town ? `${at.title}, ${at.a.town}` : at.title, file = () => ATLASMAP.fileAt(at.a.j, null);
  const miles = f => f < 1000 ? `${(Math.round(f / 10) * 10).toLocaleString()} ft` : ROUTE.miles(f);

  /* ---- the bar. The small line under each name is the answer, so most of the time nothing has to be tapped. ---- */
  function bar() {
    const b = $('sizebar'); b.hidden = !at; if (!at) return; const plan = !!file();
    b.replaceChildren(...TABS.filter(([k]) => k !== 'plan' || plan).map(([k, name]) => { const q = el('button', said[k] && said[k][1] ? 'hot' : '', name); q.type = 'button'; q.dataset.tab = k; q.setAttribute('aria-pressed', k === tab); if (said[k] && said[k][0]) q.append(el('small', '', said[k][0])); q.onclick = () => show(k); return q; }));
    room();
  }
  const room = () => document.body.style.setProperty('--bar', $('sizebar').offsetHeight + 'px');
  addEventListener('resize', () => { if (at) room(); });
  /* What goes under each name. Worked out after the address is on the screen, so the address never waits for it. */
  function answers() {
    const mine = ++turn, a = at.a, step = [
      () => { const f = setup(a.j, a.x, a.y), H = hoses(); if (!f) return; if (f.lost) { said.hose = said.stage = ['Driveway not on map', true]; return; } const w = H.supply(f.engine, f.door, book.D.hydrants, { want: 1 })[0], far = !w || w.hose > HOSE.CARRY.supply * 2; said.hose = far ? ['No hydrant in reach', true] : [`${comma(w.hose)} ft of 5"`, w.engines > 1]; const st = f.stage; said.stage = [st.street && st.why !== 'back' ? st.street : `About ${Math.max(50, st.feet)} ft ${st.beyond ? 'past' : 'back'}`];
        const into = book.ways2.into(a.x, a.y); said.ways = into ? [into.around ? 'Drive all around' : into.roads.length > 1 ? `${into.roads.length} roads` : into.roads[0][0], into.gate] : (b => f.dead ? ['One way in', true] : b > 150 ? [`${comma(b)} ft off the road`, true] : [f.road || ''])(Math.round(H.setback(f) / 10) * 10); },
      () => { const h = a.hydrants.find(r => r.h.ok); if (h) said.water = [/\d/.test(h.h.flow || '') ? h.h.flow.replace(/ by cap color/i, '') : `Hydrant ${h.h.t || ''}`.trim()]; else { const r = road('F'); if (r) said.water = [`Fill site ${miles(r.feet)}`, true]; } },
      () => { const r = road('L'); if (r) said.lz = [miles(r.feet)]; },
      () => { const f = file(); if (!f) return; const n = f.docs.reduce((k, m) => k + m.d.length, 0); said.plan = [f.plans.length ? f.plans[0].date.replace(/ \d+,/, '') : n ? `${n} document${n > 1 ? 's' : ''}` : 'On file']; }
    ]; (function next() { if (mine !== turn || !step.length) return; try { step.shift()(); } catch (err) { console.error(err); } bar(); setTimeout(next, 20); })();
  }
  const road = t => { const R = ways2(), s = R.start(at.a.x, at.a.y, at.a.j >= 0 ? book.D.streets[book.D.places.s[at.a.j]] : ''); return s ? R.to(s, book.spots(t).map(m => ({ m, x: m.x, y: m.y, ...(m.site ? { g: m.site.g, inn: m.site.inn } : {}) })), { low: t === 'L' })[0] : null; };

  /* ---- a button was tapped ---- */
  function layersFor(k) { added.forEach(id => { if (ATLASMAP.layers.has(id)) ATLASMAP.layers.flip(id); }); added = (k === 'ways' ? ['ways', 'access'] : k === 'plan' ? ['access', 'hazard'] : ['stage', 'lz'].includes(k) ? ['power'] : k === 'size' && at && at.a.flood ? ['lines'] : [] /* the flood color and its warning come up by themselves when the address is in one */).filter(id => !ATLASMAP.layers.has(id)); added.forEach(id => ATLASMAP.layers.add(id)); }
  function show(k) {
    const { a, me } = at, from = { x: a.x, y: a.y, j: a.j, name: nameIt() }; if (lay) kept = lay; tab = k; layersFor(k); near.from = from; $('found').hidden = true; $('note').hidden = true;
    if (k === 'size') { keep(a); card(placeCard(a, me || undefined)); aim(a.x, a.y, 1.4); near.from = from; }
    else if (k === 'hose' || k === 'stage') { if (kept && kept.x === a.x && kept.y === a.y) { lay = kept; hoseCard(true); } else hose(a.j, a.x, a.y, from.name); }
    else if (k === 'ways') ways();
    else if (k === 'water') water(from);
    else if (k === 'lz') nearCard('L', from, { name: 'Landing Zone' });
    else if (k === 'plan') plan();
    bar();
  }
  const around = (l, most = 1.6) => { const X = l.map(q => q.x), Y = l.map(q => q.y), g = gap(), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y); middle((x0 + x1) / 2, (y0 + y1) / 2, Math.min(most, (g.w - 110) / Math.max(1, (x1 - x0) * book.squeeze * PLANS.YARD), (g.h - 110) / Math.max(1, (y1 - y0) * PLANS.YARD)), g); };

  function ways() {
    const { a, part_: p } = at, f = setup(a.j, a.x, a.y), out = [], lane = [];
    if (f && !f.lost) { const back = Math.round(hoses().setback(f) / 10) * 10; lane.push(fact(f.road || 'Road with no name', [f.dead ? 'One way in and out' : f.one ? 'One-way street' : '', f.width ? `About ${f.width} ft wide` : '', back > 150 ? `Building sits about ${comma(back)} ft off the road${f.drive ? ', by its driveway' : ', in a straight line'}` : ''].filter(Boolean).join('\n'), '', f.dead || f.one || f.width || back > 150 ? 'orange' : 'green')); }
    else if (f) lane.push(fact('Our map does not show the driveway', `Closest road is ${f.road || 'one with no name'}. It may not be the way in.`, '', 'orange'));
    if (lane.length) out.push(part('Road in Front', lane, p.cross || null)); else if (p.cross) out.push(p.cross);
    if (p.ways) { p.ways.firstChild.textContent = 'Openings From the Road'; out.push(p.ways); } if (p.avoid) out.push(p.avoid); const gates = a.here.filter(m => !m.same && m.kind === 'Locked Access Point'); if (gates.length) out.push(part('Locked Gates & Doors', gates.map(m => item(m)), onlyIar(gates)));
    out.push(el('p', 'src', 'On the map: teal is a service road, red is an emergency access road, pale lines are parking lot lanes, brown is a dirt track.'));
    keep(a); card([head('Ways In', nameIt()), ...out]); map.pin({ x: a.x, y: a.y }); middle(a.x, a.y, .95);
  }
  function water(from) {
    const { a, part_: p } = at, first = [p.water && p.water.cloneNode(true)].filter(Boolean) /* fill sites nobody has published stay one more tap away, below the published ones */, plugs = a.hydrants.slice(0, 3).map(r => r.h);
    nearCard('F', from, { first, still: !!plugs.length, name: 'Water' }); if (!plugs.length) return; map.keep([...plugs, ...a.here.filter(m => ['FDC', 'Standpipe Connection'].includes(m.kind))]); map.pin({ x: a.x, y: a.y }); around([a, ...plugs]);
  }
  /* Google Earth in 3D, aimed at the building from Side A. Only with internet. A link cannot start Google's orbit, so the small line says how to turn it.
     The ground height has to be right, or Google Earth moves the camera somewhere else. Ours comes from the laser survey. */
  /* Where the engine stands at the road, and which way the front of the building is from there. */
  function face(a) {
    try { const f = setup(a.j, a.x, a.y); if (f && !f.lost && f.engine && f.door) { const e = f.engine, d = f.door; return { x: e.x, y: e.y, h: Math.round((Math.atan2((d.x - e.x) * book.squeeze, d.y - e.y) * 180 / Math.PI + 360) % 360) % 360 }; } } catch { /* then it looks north */ }
    return { x: 0, y: 0, h: 0 };
  }
  let hills = null;
  function earthLink(a) {
    const D = book.D.from, land = hills, ft = land ? land.at(a.x, a.y) : null; if (ft === null || ft === undefined) return '';
    const h = face(a).h;
    return `https://earth.google.com/web/@${(D[1] + a.y / 1e5).toFixed(6)},${(D[0] + a.x / 1e5).toFixed(6)},${Math.round(ft / 3.28084) + 3}a,170d,35y,${h}h,58t,0r`;
  }
  /* Google Street View from the road in front, looking at Side A. Google picks its closest picture to that spot. Nothing when our map does not know the way in. */
  function streetLink(a) { const D = book.D.from, f = face(a); return f.x ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${(D[1] + f.y / 1e5).toFixed(6)},${(D[0] + f.x / 1e5).toFixed(6)}&heading=${f.h}&pitch=5&fov=80` : ''; }
  function earth() {
    if (!navigator.onLine) return null; const a = at.a; if (!hills) ATLASMAP.ground().then(l => { hills = l; });
    const two = el('div', 'big2'), link = (id, t, href, tap) => { const b = el('a', '', t); b.id = id; b.href = href; b.target = '_blank'; b.rel = 'noopener'; if (tap) b.onclick = tap; two.append(b); return b; }, road = streetLink(a);
    const b = link('earth', '3D View', 'https://earth.google.com/web/', () => { b.href = earthLink(a) || `https://earth.google.com/web/search/${encodeURIComponent(nameIt() + ', NJ')}`; } /* worked out at the tap: the ground heights open a moment after the address */);
    if (road) link('street', 'Street View', road);
    return part('Look From Outside', two, el('p', 'src', 'To orbit in 3D View: put two fingers on the screen and turn them like a knob. Slide two fingers up or down to tilt. Google pictures can be years old. Needs internet.'));
  }
  function plan() {
    const { a, part_: p } = at, f = file(), b = prePart(a), docs = docButtons([...f.docs.flatMap(m => m.d.map(([l, n]) => [ATLASMAP.neat(l), n])), ...f.plans.flatMap(q => q.d.map(([l, n]) => [l, n]))]);
    b.firstChild.textContent = 'Open the Whole Preplan'; keep(a, ...f.docs); card([head('Preplan', nameIt()), b, docs && part('Plans & Documents', docs, iar()), p.warn, p.in, p.plan].filter(Boolean)); map.pin({ x: a.x, y: a.y }); around([a, ...f.docs.filter(m => book.meters(a.x, a.y, m.x, m.y) < 400)]);
  }

  return {
    get tab() { return tab; }, get at() { return at; }, show, earthLink, streetLink,
    /* plans.js hands every address here. What is most urgent comes first. */
    card(got) {
      const fresh = !at || at.a.x !== got.a.x || at.a.y !== got.a.y; at = got; if (fresh || tab !== 'size') { layersFor('size'); tab = 'size'; } const { a, me, top, part_: p } = got; if (fresh) { said = {}; kept = null; answers(); if (!me) { $('q').value = nameIt(); $('clear').hidden = false; } } bar();
      const more = el('div', 'big2'), link = (t, href) => { const q = el('a', '', t); q.href = href; more.append(q); }, where = a.j >= 0 ? `${book.address(a.j)}, ${book.townOf(a.j)}` : ''; if (where) { link('Start Field Notes', 'reports.html#' + new URLSearchParams({ address: where })); link('Everything in Recon', 'plans.html#q=' + encodeURIComponent(where)); }
      return [top, boxLine(a, me, null), earth(), me && me.hw ? mileParts(me.hw) : null, me ? p.cross : null, ...'warn drop power in life building avoid plan tanks pipe rail signs snaps'.split(' ').map(k => p[k]), me ? null : p.cross, p.calls, more.children.length ? more : null].filter(Boolean);
    },
    /* On the card of a hydrant or a pin: one tap back to the address. */
    back() { if (!at) return null; const b = el('button', 'back', `Back to ${at.title}`); b.id = 'sizeback'; b.onclick = () => show('size'); tab = ''; bar(); return b; },
    clear() { at = null; layersFor(''); tab = ''; turn++; bar(); document.body.style.removeProperty('--bar'); }
  };
})();
