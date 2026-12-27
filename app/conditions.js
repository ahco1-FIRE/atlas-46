/* Conditions: weather warnings, wind, rivers and traffic cameras. Needs internet, so the home screen only shows its button when there is some. Shows only fresh answers. */
'use strict';
(() => {
  const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const part = (title, ...kids) => { const s = el('section', 'part'); s.append(el('h3', '', title), ...kids.flat().filter(Boolean)); return s; };
  const fact = (b, span, small, cls = '') => { const d = el('div', 'fact ' + cls); d.append(el('b', '', b)); if (span) d.append(el('span', '', span)); if (small) d.append(el('small', '', small)); return d; };
  const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), day = t => (new Date(t).toDateString() === new Date().toDateString() ? 'today' : new Date(t).toLocaleDateString('en-US', { weekday: 'long' })) + ' ' + clock(t);
  const river = r => fact(`${r.name}: ${r.feet.toFixed(1)} ft`, r.stage, day(r.at), r.rank < 3 ? 'red' : r.rank === 3 ? 'orange' : 'blue');
  let turn = 0;
  async function look() {
    const mine = ++turn, [w, a, r] = await Promise.all([LIVE.warnings(), LIVE.wind(), LIVE.rivers()]), out = []; if (mine !== turn) return;
    if (w) out.push(part('Weather warnings', w.length ? w.map(q => { const d = el('div', 'warn'); d.append(el('b', '', q.event), `Until ${day(q.until)}.${q.what ? '\n' + q.what : ''}${q.when ? '\nWhen: ' + q.when : ''}`); return d; }) : fact('None for our area right now', '', '', 'green')));
    if (a) out.push(part('Wind and temperature', fact(a.speed ? `Wind from the ${a.from || 'changing directions'}, ${a.speed} mph${a.gust ? `, gusts ${a.gust}` : ''}` : 'Wind calm', [a.temp != null && `${a.temp}\u00b0F`, a.damp != null && `${a.damp}% humidity`].filter(Boolean).join(', '), `${a.place}, ${clock(a.at)}`, 'blue')));
    if (r && r.length) { const all = r.map(river), box = part('Rivers and streams', all.slice(0, 6)); if (all.length > 6) { const b = el('button', 'back', `Show all ${all.length}`); b.onclick = () => b.replaceWith(...all.slice(6)); box.append(b); } out.push(box); }
    if (out.length) {
      const go = el('a', 'back away', 'Open 511NJ cameras'); go.href = 'https://511nj.org/camera'; go.target = '_blank'; go.rel = 'noopener noreferrer';
      out.push(part('Traffic cameras', LIVE.cameras.map(([where, list, name]) => fact(where, `Camera List: ${list}\nThen tap: ${name}`)), go)); out.push(el('p', 'src', 'Weather and rivers: National Weather Service. Cameras: NJ Department of Transportation.'));
    }
    $('live').replaceChildren(...(out.length ? out : [el('p', '', 'No internet right now. The rest of ATLAS 46 works without it.')]));
  }
  $('again').onclick = () => { $('live').replaceChildren(el('p', 'src', 'Checking.')); look(); };
  addEventListener('online', look); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); setInterval(() => { if (!document.hidden) look(); }, 3e5); look();
})();
