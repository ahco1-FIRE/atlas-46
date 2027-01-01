/* ATLAS Home Base: the screen on the computers in Stations 1 and 2. Files who was at the station for a call, under the same call number the officers use in Field Notes. */
'use strict';
const $ = id => document.getElementById(id), make = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const SITE = 'https://www.ahco1.com/';
/* Everything here opens the website, where each member signs in with their own company account. Nothing is copied into ATLAS, so a change on the website is a change here.
   To add a button, add a line: its drawing (icons.js), its name, where it opens, and a few words about it. */
const APPS = [
  ['signup', 'Event sign-ups', 'members.html#sec-mem-signups', 'Standbys, parades, events'],
  ['calendar', 'Company calendar', 'members.html#sec-mem-calendar', 'Drills, meetings and more'],
  ['book', 'SOGs and documents', 'mem-resources.html#sec-mem-docs', 'Guidelines, by-laws, training'],
  ['wrench', 'Truck problem list', 'members.html#sec-mem-issues', 'What is open, what is fixed'],
  ['people', 'Members area', 'members.html', 'Everything on the website'],
];
const FORMS = [
  ['Trucks, gear and money', [
    ['truck', 'Report a truck problem', 'members.html#fold-apparatus', 'Or clear one that is fixed'],
    ['gear', 'Request gear or equipment', 'members.html#fold-gear', 'New gear, a size swap, uniforms'],
    ['receipt', 'Claim a reimbursement', 'members.html#fold-reimburse', 'Money you spent for the company'],
    ['back', 'Pay the company back', 'members.html#fold-payback', 'Trips, tickets and the like']]],
  ['Training and company life', [
    ['flag', 'Report an activity', 'members.html#fold-activity', 'Work details, parades, standbys'],
    ['course', 'Enroll in a course', 'members.html#fold-training', 'County, state or in-house'],
    ['signup', 'Event sign-ups', 'members.html#sec-mem-signups', 'Put your name down'],
    ['join', 'Join or leave a committee', 'members.html#fold-committee', 'Or correct the list'],
    ['award', 'Nominate somebody', 'members.html#fold-nomination', 'For an office or an award'],
    ['house', 'Use of the firehouse', 'members.html#fold-firehouse', 'Ask for the hall'],
    ['camera', 'Social media post', 'members.html#fold-social', 'Suggest something to share'],
    ['swap', 'Swap board post', 'members.html#fold-swap-post', 'Give away, trade or lend']]],
  ['Access, help and paper forms', [
    ['key', 'Key fob or building access', 'members.html#fold-access', 'New, lost or changed'],
    ['folder', 'Access to files or apps', 'members.html#fold-systems', 'A folder, an app or a group'],
    ['help', 'Sign-in help', 'members.html#fold-signin', 'Locked out of something'],
    ['files', 'All company forms', 'mem-resources.html#sec-mem-docs', 'Every form, to print or fill in']]],
];
const RIGS = ['B46', 'C46', 'CAR461', 'CAR462', 'CAR463', 'DC46', 'E461', 'E462', 'GAT46', 'PT46', 'S46', 'TL46', 'TRL463', 'U46'];
const DRAFT = 'atlas46-station-draft', IDLE = 5 * 60000;
const two = n => String(n).padStart(2, '0'), today = () => { const d = new Date(); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const nice = d => { const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
const people = n => `${n} ${n === 1 ? 'person' : 'people'}`;
/* The same rule as Field Notes: 3, 27 3 and 27-003 all become 27-0003. See runno.js. */
const callNo = (t, date) => RUNNO.full(t, date.slice(2, 4));
const byLine = (a, b) => { const x = /\d/.test(a.split(' ')[0]), y = /\d/.test(b.split(' ')[0]); return y - x || a.localeCompare(b, 'en', { numeric: true }); };
const nameOf = who => who.replace(/^\S*\d\S*\s+/, '').toLowerCase();
const match = (list, find) => { const words = find.toLowerCase().split(/\s+/).filter(Boolean); return list.filter(w => { const l = w.toLowerCase(), parts = l.split(/[\s,'\u2019-]+/); return words.every(x => l.startsWith(x) || parts.some(p => p.startsWith(x))); }); };

let st = '', HOME = '', roster = [], members = [], line = [], recent = { list: [], fresh: false, jobs: [] }, draft = null, picked = new Set(), sentIds = new Map(), touched = Date.now(), open = null, armed = false, busy = false, printing = false, older = false;
const other = () => st === '1' ? '2' : '1', keep = () => { try { draft ? localStorage.setItem(DRAFT, JSON.stringify(draft)) : localStorage.removeItem(DRAFT); } catch { /* the form still works */ } };
const toast = (text, good) => { const t = $('toast'); t.textContent = text; t.style.background = good ? '' : '#ffb84d'; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 7000); };
const show = id => { for (const m of ['home', 'more', 'forms', 'form', 'call', 'boss']) $(m).hidden = m !== id; $('foot').hidden = id === 'form'; scrollTo(0, 0); };
const opt = (v, t) => { const o = make('option', t); o.value = v; return o; }, called = c => c.number ? 'Call ' + c.number : c.address || (c.cad ? 'CAD ' + c.cad : 'Call');
/* The same rule as the receiver: house number and first word of the street. */
const placeKey = v => { const s = String(v || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(), hw = /(?:^| )(\d{1,3}) (?:(north|south|east|west|n|s|e|w)(?:bound)? )?(?:mile|mm|mp)(?: marker)? (\d+)/.exec(s); if (hw) return 'highway ' + hw[1] + (hw[2] || '').charAt(0) + ' mile ' + hw[3]; const m = /^(\d+) (?:(?:n|s|e|w|north|south|east|west) )?([a-z]+)/.exec(s); return m ? m[1] + ' ' + m[2] : s; };

/* Prints one page. In a browser started with silent printing it goes straight to the printer. Otherwise the print window opens. */
/* Chrome adds the date and a web address to every page it prints. A form that names those corners itself, even as empty, is left alone. */
const BARE = `<style>@page{${['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'].map(x => `@${x}{content:""}`).join('')}}</style>`;
const paper = html => new Promise(ok => { const f = document.createElement('iframe'); f.className = 'paper'; f.srcdoc = html.replace('</head>', BARE + '</head>'); f.onload = () => { setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); ok(true); } catch { ok(false); } setTimeout(() => f.remove(), 60000); }, 150); }; document.body.append(f); });
/* A page that is already a PDF, filled in on the company's own form. */
const paperFile = b64 => new Promise(ok => { const u = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'application/pdf' })), f = document.createElement('iframe'); f.className = 'paper'; f.src = u; const late = setTimeout(() => { f.remove(); ok(false); }, 30000); /* a page that never opens must not hold up the next one */ f.onload = () => { clearTimeout(late); setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); ok(true); } catch { ok(false); } setTimeout(() => { f.remove(); URL.revokeObjectURL(u); }, 60000); }, 900); }; document.body.append(f); });
/* If Chrome is set to download PDF files instead of opening them, a PDF would print as a blank page. Then the older sheet is asked for. */
const noPdf = () => navigator.pdfViewerEnabled === false, printOut = a => a.pdf ? paperFile(a.pdf) : paper(a.html);
/* What an officer already filled in on a tablet. Station 1 checks it and files it, because the station is what prints and what the members are emailed. */
const fromField = c => (c && c.field || []).filter(x => x.report).slice(-1)[0], came = c => (fromField(c) || {}).report;
/* A test page sent here by an administrator. */
const handed = new Set(), failed = new Map();
async function printSent(id) {
  if ((failed.get(id) || 0) > 2) return; /* tried three times. It is tried again after the page is opened again. */
  if (!handed.has(id) && !PRINTS.had(id)) {
    const a = await ATLAS.desk('paper', { job: id }); if (a.gone) return;
    try { if (!await PRINTS.hand(id, a)) throw new Error('The print window did not open'); handed.add(id); } catch (err) { console.error(err); failed.set(id, (failed.get(id) || 0) + 1); return; }
  }
  await ATLAS.desk('printed', { job: id });
}
/* Pages waiting for this station's printer. Each is crossed off only after it was handed to the printer. */
/* Two Home Base windows on one computer must not both print the same sheet. The first one holds the job, and the other takes over when it closes. */
let printer = !navigator.locks;
if (navigator.locks) navigator.locks.request('atlas46-print', () => { printer = true; printJobs(); return new Promise(() => {}); }).catch(() => { printer = true; });
async function printJobs() { if (printing || !printer || !recent) return; printing = true; try { for (const j of recent.jobs || []) { /* a page that was handed over is never printed again, even if Google is too busy to hear about it */ if (!PRINTS.had(j.id)) { let a = j; if (j.form && !(noPdf() && j.html)) { a = await ATLAS.desk('paper', { call: j.call, job: j.id }); if (a.gone) continue; } if (!await PRINTS.hand(j.id, a)) continue; } await ATLAS.desk('printed', { call: j.call, job: j.id }).catch(() => {}); } recent.jobs = []; for (const id of recent.prints || []) await printSent(id); recent.prints = []; } catch { /* asked for again at the next check */ } finally { printing = false; PRINTS.look(); } }

/* ---- the first screen ---- */
async function waiting() { return (await ATLAS.status()).list.filter(e => e.attend); }
/* What is on this screen: the company's list, with anything still waiting on this computer laid over it. */
async function calls() {
  const list = recent.list.map(c => ({ ...c, stations: { ...c.stations } }));
  for (const e of await waiting()) { const a = e.attend, s = a.station, rec = { id: e.id, by: a.by, people: a.people, waiting: true }; let c = list.find(x => x.id === a.call || Object.values(x.stations).some(y => y.id === e.id)); if (!c) { c = { id: '', local: e.id, number: a.number, cad: '', date: a.date, address: a.address, oic: '', notes: [], all: [], stations: {}, printed: {} }; list.unshift(c); } c.stations[s] = rec; }
  return list;
}
async function drawHome() {
  /* Only calls that still need something. The rest wait behind one button. */
  const all = await calls(), fresh = c => !c.stations[st] && Date.parse(today()) - Date.parse(c.date) <= 864e5, needs = c => c.changed || !c.finished || c.local || fresh(c) /* the officer has it, but this station can still add its people today or tomorrow */, now = all.filter(needs).sort((a, b) => !!fresh(a) * !!a.finished - !!fresh(b) * !!b.finished).slice(0, 3), list = older ? all : now, rows = [], hidden = all.length - now.length;
  $('home').classList.toggle('tall', older); $('earlier').hidden = !hidden; $('earlier').textContent = older ? 'Show fewer calls' : `Show earlier calls (${hidden})`;
  for (const c of list) {
    const li = make('li'), head = make('div'), here = c.stations[st], far = c.stations[other()];
    head.append(make('b', called(c)), make('span', [nice(c.date), c.number ? c.address : 'No run number yet'].filter(Boolean).join(', ')), make('span', [far ? `Station ${other()}: ${people(far.people.length)}` : `Station ${other()}: not in yet`, c.notes.length ? 'Field Notes: ' + c.notes.join(', ') : ''].filter(Boolean).join('.  '), 'soft'));
    if (c.changed) head.append(make('span', 'Changed after it was sent to the officer', 'due'));
    const acts = make('div', '', 'acts'), b = make('button', here ? `${here.waiting ? 'Waiting to send' : HOME + ' filed'}: ${people(here.people.length)}` : `Fill out ${HOME}`, here ? 'done' : 'todo'); b.onclick = () => startForm(c, st); acts.append(b);
    /* The officer works from Station 1, where the paper log is. */
    if (!c.local && st === '1') { const o = make('button', c.changed ? 'Officer: send again' : c.finished ? (c.oic ? 'Officer: done' : 'Officer: none yet') : 'Officer: run number', 'change'); o.onclick = () => openCall(c.id); acts.append(o); }
    li.append(head, acts); rows.push(li);
  }
  const lone = recent.list.filter(c => c.waits).length; $('claim').hidden = !lone; $('claim').textContent = lone === 1 ? '1 call needs an officer' : `${lone} calls need an officer`;
  $('calllist').replaceChildren(...(rows.length ? rows : [make('li', all.length ? 'Every call is done.' : 'No calls in the last two weeks. Press New call to start one.', 'none')]));
  const today_ = today(), notes = (recent.board || []).filter(m => !m.until || m.until >= today_); $('board').hidden = !notes.length; /* a message ends on time even with no internet */
  $('notes').replaceChildren(...notes.map(m => { const d = make('div', '', m.hot ? 'note hot' : 'note'); d.append(make('p', m.text), make('small', 'Posted ' + nice(m.on))); return d; }));
  $('unfinished').hidden = !draft; if (draft) $('unfinished').textContent = `Finish the attendance you started${draft.address ? ': ' + draft.address : ''}`;
  const off = navigator.onLine === false; for (const x of ['links', 'morelinks', 'forms']) $(x).classList.toggle('off', off); $('siteoff').hidden = !off;
  $('fresh').textContent = recent.fresh ? '' : recent.time ? 'No connection. List from ' + new Date(recent.time).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'No connection yet';
  const n = (await waiting()).length, s = await ATLAS.status(); $('net').className = n || off ? 'wait' : ''; $('net').textContent = n ? `${n} attendance waiting to send. ${off ? 'It goes by itself when the internet is back. To send it now, print it and use the fax.' : s.problem ? s.problem.message : 'Sending'}` : off ? 'No internet. Attendance still works.' : 'Everything is sent';
}
const names = async () => { roster = await ATLAS.roster(); members = roster.map(m => `${m[0]} ${m[1]}`.trim()).sort(byLine); line = roster.filter(m => /^(y|act|capt)/i.test(m[3] || '')).map(m => `${m[0]} ${m[1]}`.trim()).sort(byLine); };
async function refresh() { recent = await ATLAS.calls(); if (st && await ATLAS.station() !== st) return location.reload(); /* this computer was moved to the other station */ await names(); if (!$('home').hidden) await drawHome(); else if (!$('form').hidden) drawForm(); else if (!$('call').hidden) drawCall(); printJobs(); }

/* ---- the attendance form. The run number is never needed here, because Station 2 fills this out before there is one. ---- */
let sure = ''; const confirmed = text => { if (sure === text) { sure = ''; return true; } sure = text; toast(text); setTimeout(() => { sure = ''; }, 7000); return false; };
function startForm(c, station) {
  const same = draft && c && draft.station === station && (draft.call ? draft.call === c.id : draft.id === c.local);
  if (draft && !same && draft.people.length && !confirmed('You have an attendance you did not finish. Tap again to drop it.')) return;
  if (!same) { const had = c && c.stations[station]; draft = { id: had ? had.id : crypto.randomUUID(), station, call: c ? c.id : '', was: c ? c.id : '', number: c ? c.number : '', date: c ? c.date : today(), address: c ? c.address || '' : '', by: had ? had.by : '', people: had ? had.people.map(p => ({ who: p.who, unit: p.unit, ...(p.guest ? { guest: 1 } : {}) })) : [], step: 1, report: station === '1' && station === st ? structuredClone(had && had.report || came(c) || (c && c.type ? { type: c.type } : {})) : null }; }
  openForm();
}
function openForm() { if (draft.step === 2) draft.step = 1; picked.clear(); const typed = draft.station !== st, always = typed ? '' : '1'; sheetAt = new Set(typed ? [] : ['1', st]); printers($('sheetprinters'), sheetAt, always + (typed || st !== '2' ? '' : '2')); armed = false; $('same').hidden = true; for (const k of ['number', 'date', 'address', 'by']) $(k).value = draft[k]; $('date').max = today(); $('find').value = ''; $('formmsg').textContent = $('pullmsg').textContent = ''; keep(); show('form'); drawForm(); if (!draft.call && !draft.address) $('address').focus(); }
/* People a tablet submitted for this call who are not on this sheet, or on the other station's, yet. */
const fromTablets = (call, listed) => (call.field || []).map(x => ({ from: x.from, people: x.people.filter(p => p.unit && !listed.has(nameOf(p.who))) })).filter(x => x.people.length);
const alreadyOn = call => new Set([...draft.people.map(p => nameOf(p.who)), ...Object.keys(call.stations || {}).filter(s => s !== draft.station).flatMap(s => call.stations[s].people.map(p => nameOf(p.who)))]);
/* One tap asks Google again and brings in whatever the tablets sent, so nobody waits for the next minute. */
$('pull').onclick = async () => {
  const say = t => { $('pullmsg').textContent = t; }, id = draft.call, AT = 'Station ' + draft.station; $('pull').disabled = true; say('Checking the tablets.');
  try { await refresh(); } catch (err) { console.error(err); } finally { $('pull').disabled = false; }
  if (!draft || draft.call !== id) return; const call = recent.list.find(c => c.id === id); if (!call) return say('This call is not on the list any more.');
  const names = [], seen = alreadyOn(call), came_ = fromTablets(call, seen); let n = 0;
  for (const x of came_) { names.push(x.from); for (const p of x.people) if (!seen.has(nameOf(p.who))) { seen.add(nameOf(p.who)); draft.people.push({ who: p.who, unit: RIGS.includes(p.unit) ? p.unit : AT }); n++; } }
  if (draft.report && !wrote({ ...draft.report, type: '' }) && came(call)) draft.report = structuredClone(came(call)); keep(); drawForm();
  const off = recent.fresh ? '' : ' No internet right now, so this is what the computer already had.', late = (call.started || []).join(' and ');
  say((n ? `Brought in ${n === 1 ? '1 person' : n + ' people'} from ${names.join(' and ')}. Take off anybody who should not be on this sheet.` : (call.field || []).some(x => x.people.length) ? 'Everybody the tablets listed is already on a sheet.' : late ? `${late} started this call but has not submitted yet.` : 'No tablet has submitted attendance for this call yet.') + off);
};
const unitOf = who => (draft.people.find(p => nameOf(p.who) === nameOf(who)) || {}).unit;
function drawForm() {
  const AT = 'Station ' + draft.station, far = draft.station !== st;
  $('formtitle').textContent = far ? `Station ${draft.station}'s paper sheet` : draft.report ? `${AT} attendance and call report` : `${AT} attendance`;
  if (document.activeElement !== $('which')) { $('which').replaceChildren(opt('', 'A call that is not on this list'), ...recent.list.map(c => opt(c.id, [nice(c.date), c.number, c.address || (c.cad ? 'CAD ' + c.cad : '')].filter(Boolean).join(', ')))); $('which').value = recent.list.some(c => c.id === draft.call) ? draft.call : ''; }
  $('newcall').hidden = !!draft.call && recent.list.some(c => c.id === draft.call);
  const two_ = !!draft.report, second = two_ && draft.step === 2; $('steps').hidden = !two_; $('step1').setAttribute('aria-pressed', !second); $('step2').setAttribute('aria-pressed', second); $('formcols').hidden = second; $('report').hidden = !second; $('submit').textContent = two_ ? (second ? 'Submit attendance and report' : 'Next: call report') : 'Submit attendance'; $('sheetprinters').hidden = two_ && !second;
  if (second) { $('place').hidden = true; $('send').hidden = false; return; }
  const call = recent.list.find(c => c.id === draft.call), listed = call && alreadyOn(call);
  $('bring').hidden = far || !call; if (call) $('pull').textContent = (n => n ? `Get attendance from the tablets: ${n === 1 ? '1 person' : n + ' people'}` : 'Get attendance from the tablets')(fromTablets(call, listed).reduce((n, x) => n + x.people.length, 0));
  const by = $('by').value.trim(), who = members.includes(by) ? [] : by ? match(members, by).slice(0, 6) : [];
  $('bylist').replaceChildren(...who.map(w => { const b = make('button', w); b.type = 'button'; b.onclick = () => { $('by').value = draft.by = w; keep(); drawForm(); }; return b; }));
  /* Somebody who already has a place stays on the list, dimmed, so they can be moved. Names typed in by hand are kept too. */
  const find = $('find').value.trim(), all = [...new Set([...members, ...draft.people.map(p => p.who), ...picked])].sort(byLine), found = find ? match(all, find) : all;
  const out = found.map(w => { const b = make('button', w), u = unitOf(w); b.type = 'button'; b.setAttribute('aria-pressed', picked.has(w)); if (u) { b.classList.add('set'); b.append(make('small', u)); } b.onclick = () => { if (picked.has(w)) picked.delete(w); else { [...picked].filter(x => nameOf(x) === nameOf(w)).forEach(x => picked.delete(x)); picked.add(w); } $('find').value = ''; drawForm(); }; return b; });
  if (find && !found.length) { const b = make('button', `Add "${find}"`, 'soft'); b.type = 'button'; b.onclick = () => { picked.add(find); $('find').value = ''; drawForm(); }; out.push(b); }
  $('people').replaceChildren(...out);
  $('count').textContent = draft.people.length ? `${people(draft.people.length)} on the list` : 'Nobody on the list yet'; $('formprint').hidden = !draft.people.length;
  $('placed').replaceChildren(...[AT, ...RIGS].map(u => [u, draft.people.filter(p => p.unit === u).map(p => p.who).sort(byLine)]).filter(x => x[1].length).map(([u, l]) => { const d = make('div'), ch = make('div', '', 'chips'); d.append(make('p', u === AT ? `Stayed at ${AT}` : u), ch); ch.append(...l.map(w => { const b = make('button', w); b.type = 'button'; b.append(make('small', (draft.people.find(p => p.who === w) || {}).guest ? 'From Station 1. Tap to take off' : 'Tap to take off')); b.onclick = () => { draft.people = draft.people.filter(p => p.who !== w); keep(); drawForm(); }; return b; })); return d; }));
  $('place').hidden = !picked.size; $('send').hidden = !!picked.size; $('guest').hidden = draft.station !== '2'; $('guest').setAttribute('aria-pressed', guest); $('placeask').textContent = `2. Where ${picked.size === 1 ? 'was this person' : `were these ${picked.size} people`}?`;
  $('units').replaceChildren(...[AT, ...RIGS].map(u => { const b = make('button', u === AT ? `Stayed at ${AT}` : u, u === AT ? 'stay' : ''); b.type = 'button'; b.onclick = () => { for (const w of picked) { draft.people = draft.people.filter(p => nameOf(p.who) !== nameOf(w)); draft.people.push({ who: w, unit: u, ...(guest && draft.station === '2' ? { guest: 1 } : {}) }); } picked.clear(); guest = false; $('formmsg').textContent = ''; keep(); drawForm(); if (matchMedia('(pointer: fine)').matches) $('find').focus(); /* ready for the next name */ }; return b; }));
}
$('which').addEventListener('change', () => { const c = recent.list.find(x => x.id === $('which').value); draft.call = c ? c.id : ''; draft.other = false; armed = false; $('same').hidden = true; if (c) { draft.number = c.number; draft.date = c.date; draft.address = c.address || ''; } else { draft.number = draft.address = ''; draft.date = today(); } for (const k of ['number', 'date', 'address']) $(k).value = draft[k]; keep(); $('which').blur(); drawForm(); });
for (const k of ['number', 'address', 'by']) $(k).addEventListener('input', () => { draft[k] = $(k).value.trim(); draft.other = armed = false; $('same').hidden = true; keep(); if (k === 'by') drawForm(); });
const drawNumber = RUNNO.box($('number'), () => ((draft && draft.date) || today()).slice(2, 4)); RUNNO.box($('run'), () => (((recent && recent.list || []).find(x => x.id === open) || {}).date || today()).slice(2, 4));
$('number').addEventListener('change', () => { draft.number = $('number').value = callNo($('number').value, draft.date || today()); keep(); });
$('date').addEventListener('change', () => { draft.date = $('date').value; drawNumber(); draft.number = $('number').value; draft.other = false; keep(); });
$('by').addEventListener('change', () => { const only = members.filter(w => w.split(' ')[0].toLowerCase() === draft.by.toLowerCase()); if (only.length === 1) { $('by').value = draft.by = only[0]; keep(); drawForm(); } });
$('find').addEventListener('input', drawForm);
/* Type a line number, press Enter, and that person is picked. Only when it can mean one person: a guess would put the wrong name on a call. */
$('find').addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const t = $('find').value.trim().toLowerCase(), all = t ? match(members, t) : [], sure = all.filter(w => w.split(' ')[0].toLowerCase() === t), w = sure.length === 1 ? sure[0] : all.length === 1 ? all[0] : ''; if (!w) return; picked.add(w); $('find').value = ''; drawForm(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]') && (!$('forms').hidden || !$('more').hidden)) goHome(); });
let guest = false; $('guest').onclick = () => { guest = !guest; drawForm(); };
/* The two chiefs' names at the top of the form come from the member list, never from the code. */
const chiefs = () => { const at = w => (roster.find(m => String(m[3] || '').split(',').some(x => x.trim() === w)) || [])[1] || ''; return { chief: at('Chief'), deputy: at('Deputy Chief') }; };
/* Print without filing: on the company form when the internet is there, on the built-in sheet when it is not. */
$('formprint').onclick = async () => { const b = $('formprint'); b.disabled = true; try { const oic = (recent.list.find(c => c.id === draft.call) || {}).oic || '', a = navigator.onLine === false || noPdf() ? null : await Promise.race([ATLAS.desk('paper', { attend: { ...draft, oic } }), new Promise((_, no) => setTimeout(no, 20000))]).catch(() => null); if (a && a.pdf) { await paperFile(a.pdf); return; } await paper(stationPage(draft, draft.station, draft, false, chiefs())); if (wrote(draft.report)) await paper(callPage({ ...draft, oic: (recent.list.find(c => c.id === draft.call) || {}).oic || '' }, draft.report, draft.people.map(p => ({ who: p.who, units: [p.unit] })), draft.by)); } finally { b.disabled = false; } };
function step(n) { draft.step = n; picked.clear(); keep(); if (n === 2) { const crews = {}; for (const p of [...draft.people].sort((a, b) => byLine(a.who, b.who))) (crews[p.unit] = crews[p.unit] || []).push(p.who); drawReport($('report'), draft.report, crews, keep); const f = fromField(recent.list.find(x => x.id === draft.call)); if (f && draft.station === st) $('report').prepend(make('p', `${f.from} already filled this in from the field. Check it and submit. This is the copy that prints.`, 'already')); } $('formmsg').textContent = ''; drawForm(); scrollTo(0, 0); }
$('step1').onclick = () => step(1); $('step2').onclick = () => submit(true);
let twin = null; $('sameyes').onclick = () => { draft.call = twin.id; draft.number = twin.number; draft.address = twin.address; draft.date = twin.date; $('same').hidden = true; keep(); drawForm(); submit(); }; $('sameno').onclick = () => { draft.other = true; $('same').hidden = true; keep(); submit(); };
async function submit(next) {
  if (busy) return; const d = draft, going = d.report && d.step !== 2, AT = 'Station ' + d.station, say = t => { $('formmsg').textContent = t; };
  if (!d.call && !d.address && !/\d/.test(d.number)) { say('Which call was it? Type the address or what happened.'); return $('address').focus(); }
  if (!d.date) return say('Pick the date of the call.');
  const mine = members.filter(w => w.split(' ')[0].toLowerCase() === d.by.toLowerCase()); if (mine.length === 1) { $('by').value = d.by = mine[0]; keep(); }
  if (!d.by) { say('Type your line number.'); return $('by').focus(); }
  if (members.length && !members.includes(d.by)) { say('That line number is not on the member list. Ask an officer to add you.'); return $('by').focus(); }
  if (!d.people.length) return say('Tap everybody who was here.');
  if (!d.call && !d.other) {
    const k = placeKey(d.address), day = Date.parse(d.date); twin = recent.list.find(c => (d.number && c.number === d.number) || (k.length > 3 && placeKey(c.address) === k && Math.abs(Date.parse(c.date) - day) <= 864e5));
    if (twin) { $('sameask').textContent = `Is this the same call? ${[nice(twin.date), twin.number, twin.address].filter(Boolean).join(', ')}`; $('same').hidden = false; say('Answer the question on the left.'); $('same').scrollIntoView({ block: 'center' }); return; }
  }
  const c = recent.list.find(x => x.id === d.call), filed = c && c.stations[d.station];
  if (filed && filed.id !== d.id && !armed) { armed = true; return say(`${AT} already filed ${people(filed.people.length)} for this call, by ${filed.by}. ${going ? 'Press it' : 'Submit'} again to replace that list, or press Home.`); }
  if (going) { armed = armed && !!filed; return step(2); }
  busy = true; $('submit').disabled = true;
  try {
    await ATLAS.queue({ id: d.id, app: 'Station attendance', by: d.by, title: `${AT} attendance, ${d.address || d.number}`, attend: { station: d.station, call: d.call, moved: !!d.was && d.was !== d.call, other: !!d.other, number: d.number, date: d.date, address: d.address, by: d.by, people: d.people, report: wrote(d.report) ? d.report : null, print: [...sheetAt] } });
    sentIds.set(d.id, [AT, d.address || d.number]); draft = null; keep(); show('home'); toast('Saved. Sending it now.', false); await drawHome(); settled();
  } catch { say('Could not save. Try again.'); } finally { busy = false; $('submit').disabled = false; }
}
$('submit').onclick = () => submit();
/* "Filed" is said only after the company Drive answered. */
const copies = t => t && t.later ? ` Everybody on the call gets ONE email, about ${t.minutes} minutes after the last sheet is in${(t.missing || []).length ? `. No company email for ${t.missing.join(', ')}` : ''}.` : !t || t.off ? '' : (t.failed ? ' The emailed copies did NOT go out.' : t.sent ? ' Everybody on it was emailed a copy' + (t.missing.length ? `, except ${t.missing.join(', ')} (no company email).` : '.') : ' Nobody on it has a company email, so no copies went out.');
/* Where each page went. */
const paperWords = (printed, kind) => ['1', '2'].map(s => { const w = (printed || {})[kind + '@' + s]; return w === 'emailed' ? `Sent to the Station ${s} printer.` : w === 'waiting' ? `Station ${s} prints it.` : w === 'done' ? `Printed at Station ${s}.` : w === 'failed' ? `It did NOT print at Station ${s}.` : w === 'none' ? `Station ${s} has no printer set up, so nothing printed there.` : ''; }).filter(Boolean).join(' ');
/* The two printer buttons. A Station 2 sheet always prints at Station 1, because that takes the place of the fax. */
function printers(box, on, always) { box.replaceChildren(make('span', 'Print at'), ...['1', '2'].map(s => { const b = make('button', 'Station ' + s); b.type = 'button'; b.setAttribute('aria-pressed', on.has(s)); b.disabled = always.includes(s); b.onclick = () => { if (on.has(s)) on.delete(s); else on.add(s); printers(box, on, always); }; return b; })); }
let sheetAt = new Set(), callAt = new Set();
async function settled() {
  if (!sentIds.size) return; const left = new Set((await waiting()).map(e => e.id)), done = [...sentIds].filter(([id]) => !left.has(id)); if (!done.length) return; done.forEach(([id]) => sentIds.delete(id)); await refresh();
  for (const [id, [at, what]] of done) { const c = recent.list.find(x => Object.values(x.stations).some(y => y.id === id)), k = at.slice(-1), p = c ? paperWords(c.printed, k) + (c.printed['f' + k + '@1'] ? ' The call report prints with it.' : '') : ''; toast(`Filed: ${at}, ${what}. ${p}${c ? copies(c.told.all) : ''}`, !/NOT|no printer/.test(p)); }
}

/* ---- one call, for the officer: who is on it, the run number, and off it goes ---- */
function openCall(id) { open = id; callAt = new Set(['1', st]); $('run').value = ''; $('finishmsg').textContent = ''; $('join').hidden = true; show('call'); drawCall(true); }
function drawCall(first) {
  const c = recent.list.find(x => x.id === open); if (!c) return goHome();
  $('calltitle').textContent = c.number ? 'Call ' + c.number : 'No run number yet'; $('callwhere').textContent = [nice(c.date), c.address, c.cad && 'CAD ' + c.cad].filter(Boolean).join(', ');
  const rows = ['1', '2'].map(s => { const x = c.stations[s], li = make('li'), b = make('button', x ? 'Fix' : s === st ? 'Fill out' : 'Type in their paper sheet', 'change'); li.append(make('span', x ? `Station ${s}: ${people(x.people.length)}, by ${x.by}${x.paper ? ', from paper' : ''}` : `Station ${s}: not in yet`)); if (s === st || (st === '1' && (!x || x.paper))) { b.onclick = () => startForm(c, s); li.append(b); } return li; });
  rows.push(make('li', 'Call report: ' + ((c.forms || []).length ? 'in, from ' + c.forms.join(' and ') : 'not in yet')));
  rows.push(make('li', 'Field Notes: ' + (c.notes.join(', ') || 'none yet')));
  if (c.oic) { const li = make('li'), b = make('button', 'Change', 'change'); b.onclick = () => startBoss(c); li.append(make('span', 'Officer in charge: ' + c.oic), b); rows.push(li); } $('sources').replaceChildren(...rows);
  $('pickbox').hidden = !!c.oic || c.finished; if (!c.oic && c.finished) { const li = make('li'), b = make('button', 'Claim or pass on', 'change'); b.onclick = () => { location.href = 'claim.html#' + c.id; }; li.append(make('span', 'Officer in charge: nobody yet. The Captain has it.', 'due'), b); $('sources').append(li); } if (first) { $('pick').replaceChildren(opt('', 'Pick a name'), ...(roster.some(m => /captain/i.test(m[3] || '')) ? [opt('captain', 'Not sure: send it to the Captain')] : []), ...line.map(w => opt(w, w))); $('run').value = c.number || ''; }
  $('lasthint').textContent = c.number || !recent.last ? '' : `Highest number in here so far: ${recent.last}. The paper log decides.`;
  $('finishgo').textContent = (c.finished ? 'Send it again' : 'Send to the officer in charge') + (callAt.size ? ' and print' : ''); printers($('callprinters'), callAt, '1');
  if (first) $('finishmsg').textContent = c.changed ? 'Something changed after this was sent. Send it again.' : c.finished ? said(c.sent, c.printed, c.told.all) : '';
  $('everycount').textContent = `${people(c.all.length)}, each counted once`;
  $('everylist').replaceChildren(...c.all.map(p => { const li = make('li', '', p.clash ? 'due' : ''); li.append(make('span', p.who), make('span', p.clash ? p.at.map(a => `${a.source}: ${a.unit}`).join(', ') : p.units[0] || 'No unit yet')); return li; }));
}
const said = (sent, printed, told) => [paperWords(printed, 'all'), sent === 'yes' ? 'Emailed to the officer in charge.' : sent === 'captain' ? 'Emailed to the Captain to pass on, because the officer is not known or has no company email.' : sent === 'no email' ? 'The officer has no company email on the member list, so nothing was emailed.' : sent === 'failed' ? 'The email did NOT go. Try again.' : '', copies(told).trim()].filter(Boolean).join(' ');
async function finish(join) {
  if (busy) return; const c = recent.list.find(x => x.id === open), say = t => { $('finishmsg').textContent = t; }; $('run').value = callNo($('run').value, c.date);
  if (!/\d/.test($('run').value)) return say('Type the run number from the log.');
  if (navigator.onLine === false) return say('This needs the internet. Press Print this list to keep going on paper.');
  busy = true; $('finishgo').disabled = true; $('join').hidden = true; say('Sending');
  try { const a = await ATLAS.desk('finish', { call: c.id, number: $('run').value, officer: c.finished && !c.oic ? 'captain' : $('pick').value, join, print: [...callAt] }); await refresh(); drawCall(true); say(said(a.sent, a.printed, a.told)); }
  catch (err) { if (err.why === 'join') { say(''); $('joinask').textContent = err.message; $('join').hidden = false; } else say(err.why === 'net' ? 'No answer from the company Drive. Try again.' : err.message); }
  finally { busy = false; $('finishgo').disabled = false; }
}
$('finish').onsubmit = e => { e.preventDefault(); finish(false); }; $('joinyes').onclick = () => finish(true); $('run').addEventListener('input', () => { $('join').hidden = true; });
$('callprint').onclick = () => { const c = recent.list.find(x => x.id === open); if (c) paper(allPage(c, c.all)); };

/* ---- change the officer in charge. Needs the internet, because the PIN is checked by the company list and never kept here. ---- */
function startBoss(c) {
  if (navigator.onLine === false) return toast('This needs the internet. Try again when it is back.');
  const group = (label, l) => { const g = make('optgroup'); g.label = label; g.append(...l.map(w => opt(w, w))); return g; };
  $('bosscall').textContent = `${called(c)}, ${nice(c.date)}${c.number && c.address ? ', ' + c.address : ''}\nIn charge now: ${c.oic}`;
  $('to').replaceChildren(opt('', 'Pick a name'), group('Officers', line.filter(w => w !== c.oic)), group('Everybody else', members.filter(w => !line.includes(w) && w !== c.oic))); $('me').replaceChildren(opt('', 'Pick your name'), ...line.map(w => opt(w, w))); $('pin').value = ''; $('bossmsg').textContent = ''; show('boss');
}
$('bossform').onsubmit = async e => {
  e.preventDefault(); const pin = $('pin').value; $('pin').value = ''; $('bossgo').disabled = true; $('bossmsg').textContent = 'Checking';
  try { const a = await ATLAS.desk('officer', { call: open, to: $('to').value, me: $('me').value, pin, was: (recent.list.find(c => c.id === open) || {}).oic || '' }); await refresh(); openCall(open); toast(`${a.oic} is now in charge.${a.sent === 'yes' ? ' The attendance was emailed to them.' : a.sent === 'no email' || a.shared === 'no email' ? ' They have no company email, so nothing can be sent to them.' : ''}`, true); }
  catch (err) { $('bossmsg').textContent = err.why === 'net' ? 'No answer from the company Drive. Try again.' : err.message; } finally { $('bossgo').disabled = false; }
};

const goHome = () => { older = false; if (draft && !draft.people.length && !draft.by && !draft.address) { draft = null; keep(); } picked.clear(); $('pin').value = ''; show('home'); drawHome(); refresh(); };
$('formback').onclick = $('callback').onclick = goHome; $('bossback').onclick = () => { $('pin').value = ''; openCall(open); }; $('other').onclick = () => startForm(null, st); $('unfinished').onclick = openForm;
/* The website remembers whoever signed in for 30 days. On a computer everybody shares, the next member would go in as the last one. So when the station helper is running, it opens
   each link in a window of its own that remembers nobody (station/keeper.ps1). Without the helper the link opens the usual way, and the screen says to sign out. */
const helper = (() => { try { return sessionStorage.getItem('atlas46-helper') === '1'; } catch { return false; } })();
const face = (e, pic, name, about) => { const w = make('span', '', 'words'); w.append(make('b', name), make('small', about)); e.append(icon(pic), w); return e; };
const tile = ([pic, t, to, about]) => { const a = face(make('a'), pic, t, about); if (helper) { const [page, spot = ''] = to.split('#'); a.href = `atlas46-form:${page.replace('.html', '')}/${spot}`; a.addEventListener('click', () => opening(a, t)); } else { a.href = SITE + to; a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; }, moreTile = face(make('button'), 'more', 'More', 'Officers and settings'); moreTile.type = 'button'; moreTile.onclick = () => show('more');
$('links').append(...APPS.map(tile), moreTile); for (const [t, list] of FORMS) { const n = make('nav'); n.append(...list.map(tile)); $('formlist').append(make('h3', t), n); } $('formsgo').onclick = () => show('forms'); $('formsback').onclick = goHome;
if (!helper) { $('signout').hidden = $('googleout').hidden = false; } $('signin').textContent = helper ? 'Sign in once with your ahco1.com account, and fill out as many as you need. The window closes by itself after you walk away.' : 'Each form opens on the company website. Sign in with your ahco1.com account.'; $('formsgo').prepend(icon('forms')); $('other').prepend(icon('plus')); $('iar').prepend(icon('siren')); $('gchat').prepend(icon('chat')); const pinTile = face(make('a'), 'lock', 'Officers: set my PIN', 'Or change one you forgot'); pinTile.href = 'pin.html'; const adminTile = face(make('a'), 'settings', 'Admin', 'Message board, printers, officers'); adminTile.href = 'admin.html'; const claimTile = face(make('a'), 'shield', 'Officer in charge', 'Claim a call or pass it on'); claimTile.href = 'claim.html'; $('morelinks').append(claimTile, pinTile, adminTile); $('moreback').onclick = goHome; $('earlier').onclick = () => { older = !older; drawHome(); };
for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { touched = Date.now(); }, true);

/* ---- the clock, in 24 hour time ---- */
const tick = () => { const d = new Date(), t = `${two(d.getHours())}:${two(d.getMinutes())}`; if ($('time').textContent !== t) { $('time').textContent = t; $('day').textContent = d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); } };
tick(); setInterval(tick, 1000);

/* ---- I Am Responding. Their website does not allow itself to be shown inside another one, so it gets its own window, on the right half of the screen, with this one on the left. Nothing is read from it or sent to it. ----
   Once opened from here, it comes back by itself when this computer starts, until somebody closes it. That needs --disable-popup-blocking in the shortcut. Without it, press the button. */
const IAR = 'https://dashboard.iamresponding.com/', IAR_ON = 'atlas46-iar'; let iar = null;
const lasting = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { return null; } };
function openIar(asked) {
  const s = screen, x = s.availLeft || 0, y = s.availTop || 0, half = Math.floor(s.availWidth / 2); let fresh = false;
  iar = window.open('', 'atlas-iar', `popup,left=${x + half},top=${y},width=${half},height=${s.availHeight}`); /* the same name finds the window that is already open */
  if (!iar) { if (asked) toast('The browser blocked the window. Allow pop-ups for this site, then press it again.'); return; }
  try { fresh = iar.location.href === 'about:blank'; } catch { /* it is already on their website, so it is left alone */ }
  if (fresh) { try { iar.moveTo(x + half, y); iar.resizeTo(half, s.availHeight); } catch { /* it stays where it opened */ } iar.location.href = IAR; try { window.moveTo(x, y); window.resizeTo(half, s.availHeight); } catch { /* a normal browser tab cannot be moved */ } } else if (asked) iar.focus();
  lasting(IAR_ON, '1'); $('iar').setAttribute('aria-pressed', 'true');
}
$('iar').onclick = () => openIar(true);
/* Google Chat. Google does not allow it inside another page, so it gets a window on the right half. Everybody signs in as themselves, so each message carries a real name (Jason, 1 January 2027).
   Only the station helper can open it without leaving the last person signed in, so without the helper it does not open at all. */
$('gchat').onclick = () => { if (navigator.onLine === false) return toast('Operations Chat needs the internet.'); if (!helper) return toast('Operations Chat needs the station setup on this computer first, so everybody signs in as themselves. Ask an administrator.'); CHATNOTICE.show({ go() { location.href = 'atlas46-form:chat'; opening($('gchat'), 'Operations Chat'); } }); };
/* The window takes a few seconds to come up. Say so, and ignore a second press. */
function opening(b, name) { toast(`Opening ${name}. Sign in with your own ahco1.com account.`, true); for (const x of document.querySelectorAll('#gchat,#links a,#formlist a')) x.classList.add('busy'); setTimeout(() => { for (const x of document.querySelectorAll('.busy')) x.classList.remove('busy'); }, 6000); }
/* Closed by hand means closed. The windows also close one after the other when the computer shuts down, so it has to stay closed for a few looks before that counts. */
let gone = 0; setInterval(() => { gone = iar && iar.closed ? gone + 1 : 0; if (gone > 2) { iar = null; gone = 0; lasting(IAR_ON, ''); $('iar').setAttribute('aria-pressed', 'false'); } }, 2000);

/* This computer prints for the station, so it must not go to sleep while this is open. The browser takes the request back whenever the window is hidden, so it is asked again. */
const stayAwake = () => { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', stayAwake); stayAwake();

/* This screen is always open, so it swaps to a new version when nobody has touched it for five minutes and nothing is half done. */
let reg = null;
if ('serviceWorker' in navigator) { const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; r.update().catch(() => {}); }).catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); }); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
setInterval(() => {
  if (Date.now() - touched < IDLE) return; if ($('home').hidden) return goHome(); /* somebody walked away. What they started is kept. */
  /* A half-done attendance is kept on this computer and is still there after the update, so one that was forgotten never holds an update back. */
  if (reg && reg.waiting) reg.waiting.postMessage('ACTIVATE');
}, 20000);
setInterval(() => { refresh().catch(() => {}); }, 60000); setInterval(() => { if (reg) reg.update().catch(() => {}); }, IDLE);
addEventListener('online', () => refresh()); addEventListener('offline', () => { recent.fresh = false; drawHome(); });
(async () => {
  st = await ATLAS.station(); if (!st) return location.replace('./'); HOME = 'Station ' + st; $('where').textContent = HOME.toUpperCase();
  try { draft = JSON.parse(localStorage.getItem(DRAFT)); } catch { /* start clean */ }
  await drawHome(); let sum = ''; ATLAS.start(async () => { const n = (await ATLAS.roster()).length + ' ' + (await waiting()).length; if (n !== sum) { sum = n; await names(); if (!$('home').hidden) drawHome(); else if (!$('form').hidden) drawForm(); } settled(); }); if (lasting(IAR_ON)) openIar(false); await refresh();
})();
