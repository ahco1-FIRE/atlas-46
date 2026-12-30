/* An officer claims a call nobody is in charge of, or passes a call to the right officer. On a tablet, at home or anywhere with internet, and on both station computers. Always takes a PIN. */
'use strict';
(async () => {
  const $ = id => document.getElementById(id), make = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }, opt = (v, t) => Object.assign(document.createElement('option'), { value: v, textContent: t == null ? v : t });
  const NONET = 'This needs the internet. Try again when it is back.', st = await ATLAS.station(), home = () => { location.href = st ? 'homebase.html' : './'; };
  const nice = d => { const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
  const called = c => c.number ? 'Call ' + c.number : c.address || (c.cad ? 'CAD ' + c.cad : 'Call'), order = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  let calls = [], officers = [], everyone = [], open = null, touched = Date.now(), want = location.hash.slice(1);
  const names = async () => { const r = await ATLAS.roster(), n = m => `${m[0]} ${m[1]}`.trim(); officers = r.filter(m => /^(y|act|capt)/i.test(m[3] || '')).map(n).sort(order); everyone = r.map(n).filter(w => !officers.includes(w)).sort(order); };
  const row = c => { const li = make('li'), b = make('button'); b.type = 'button'; b.append(make('b', called(c)), make('span', [nice(c.date), c.number && c.address, !c.number && 'No run number yet'].filter(Boolean).join(', '), 'soft'), ...(c.oic ? [make('span', c.oic)] : [])); b.onclick = () => start(c); li.append(b); return li; };
  const show = id => { $('pick').hidden = id !== 'pick'; $('claimone').hidden = id !== 'claimone'; scrollTo(0, 0); };
  async function load(said) {
    const a = await ATLAS.calls(); calls = a.fresh ? a.list : []; await names(); const lone = calls.filter(c => !c.oic), rest = calls.filter(c => c.oic);
    $('lone').replaceChildren(...lone.map(row)); $('rest').replaceChildren(...rest.map(row)); $('lonebox').hidden = !lone.length; $('restbox').hidden = !rest.length;
    $('msg').textContent = !a.fresh ? NONET : said || (lone.length ? 'Pick the call.' : calls.length ? 'Every call has an officer. To pass one on, pick it.' : 'No calls yet.');
  }
  function start(c) {
    open = c; const group = (label, l) => { const g = make('optgroup'); g.label = label; g.append(...l.map(w => opt(w))); return g; }, had = $('me').value;
    $('title').textContent = called(c); $('about').textContent = [nice(c.date) + (c.number && c.address ? ', ' + c.address : ''), c.oic ? 'In charge now: ' + c.oic : 'Nobody is in charge yet'].join('\n');
    $('me').replaceChildren(opt('', 'Pick your name'), ...officers.map(w => opt(w))); $('to').replaceChildren(opt('', 'Pick a name'), opt('me', 'I was'), group('Officers', officers.filter(w => w !== c.oic)), group('Everybody else', everyone.filter(w => w !== c.oic)));
    if (!st) $('me').value = had; $('pin').value = $('said').textContent = ''; show('claimone');
  }
  $('form').onsubmit = async e => {
    e.preventDefault(); const pin = $('pin').value, me = $('me').value, to = $('to').value === 'me' ? me : $('to').value; $('pin').value = ''; $('go').disabled = true; $('said').textContent = 'Checking';
    try { const a = await ATLAS.desk('officer', { call: open.id, me, to, pin, was: open.oic || '' }); await load(`${a.oic} is in charge of ${called(open)}.${a.sent === 'yes' ? ' They were emailed.' : a.sent === 'captain' ? ' They have no company email, so the Captain was emailed.' : ' The email did NOT go. Tell them yourself.'}`); show('pick'); }
    catch (err) { if (err.why === 'moved') { await load(err.message); show('pick'); } else $('said').textContent = err.why === 'net' ? NONET : err.message; } finally { $('go').disabled = false; }
  };
  $('back').onclick = home; $('claimback').onclick = () => { $('pin').value = ''; show('pick'); };
  for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { touched = Date.now(); }, true);
  setInterval(() => { if (st && Date.now() - touched > 180000) home(); }, 10000); /* a shared screen never stays on this page */
  addEventListener('online', () => { if (!$('pick').hidden) load(); });
  await load(); const c = calls.find(x => x.id === want); if (c) start(c);
})();
