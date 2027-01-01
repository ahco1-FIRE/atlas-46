/* PRINTER CHECK, for the station computers. Remembers which papers were handed to the printer, so a busy moment at Google never prints the same sheet twice,
   and gives anybody at the station one button that says what is wrong in plain words. Everything here works on this computer alone. A browser can never see whether paper came out, so it asks the person standing there. */
'use strict';
const PRINTS = (() => {
  const KEY = 'atlas46-printed', SLOW = 4000, WEEKS = 21 * 864e5; let box = null, note = null, at = {};
  const read = () => { try { at = { done: {}, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { at = { done: {}, ...at }; } return at; };
  const save = () => { for (const [id, t] of Object.entries(at.done)) if (Date.now() - t > WEEKS) delete at.done[id]; try { localStorage.setItem(KEY, JSON.stringify(at)); } catch { /* kept in memory until the page closes */ } look(); };
  const had = id => !!read().done[id], when = t => new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  /* Hands one page to the printer. With silent printing this takes a moment. A print window waits for a person, so it takes long. */
  async function hand(id, page) {
    const t = Date.now(), ok = await (typeof page === 'string' ? paper(page) : printOut(page)); read();
    if (ok) { at.last = Date.now(); at.slow = Date.now() - t > SLOW; if (id) at.done[id] = Date.now(); } else at.broke = Date.now();
    if (ok) delete at.broke; save(); return ok;
  }
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const button = (text, run, cls) => { const b = el('button', text, cls); b.type = 'button'; b.onclick = run; return b; };
  /* Each line: 1 good, 0 needs a look, and what to do about it. */
  function facts() {
    read(); const how = recent.printers && recent.printers[st], off = navigator.onLine === false, n = (recent.jobs || []).length + (recent.prints || []).length;
    return [
      off ? [0, 'No internet on this computer.', 'Papers wait and print when it is back. Print on a form still works.'] : recent.fresh ? [1, 'Internet: working.'] : [0, 'The internet is on, but the company Drive did not answer.', 'Wait two minutes. If this line stays, take a photo of this screen.'],
      !recent.printers ? [0, 'The printer setting has not arrived yet.', 'It comes with the internet.'] : how === 'station' ? [1, `Setting: this computer prints for ${HOME}.`] : how === 'email' ? [1, `Setting: papers for ${HOME} are emailed to the printer, not printed by this computer.`] : [0, `Setting: printing is OFF for ${HOME}.`, 'An administrator turns it on: More, Admin, Printers.'],
      at.slow ? [0, 'Printing stopped to wait for somebody, so a print window may be opening.', 'Close Home Base. Open it again with the ATLAS Home Base shortcut on the desktop.'] : at.broke ? [0, 'The last page could not be handed to the printer.', 'Close Home Base and open it again.'] : at.last ? [1, `Last page handed to the printer: ${when(at.last)}.`] : [0, 'Nothing has been printed from this computer yet.', 'Print a test page below.'],
      n ? [0, `${n} ${n === 1 ? 'paper is' : 'papers are'} waiting to print.`, 'They print within about a minute.'] : [1, 'No papers are waiting.'],
      at.proof ? at.proof.ok ? [1, `Somebody saw a test page come out: ${when(at.proof.time)}.`] : [0, `A test page did NOT come out: ${when(at.proof.time)}.`, 'Follow the steps below, then print a test page again.'] : [0, 'Nobody has confirmed a test page here yet.', 'Print one below and go look.'],
    ];
  }
  const STEPS = {
    none: ['Nothing came out', [
      'Look at the printer. Is it on, does it have paper, and is there a message on its screen? Clear that first.',
      'Did a print window open on this screen? Close Home Base and open it with the ATLAS Home Base shortcut on the desktop.',
      'Print from Windows: click Start, type Printers, click Printers & scanners, click the station printer, then Print test page.',
      'The Windows page did NOT come out: the printer or the network is the problem, not ATLAS. Run PRINTER CHECK from the setup stick. It names the problem.',
      'The Windows page came out: take a photo of this screen and send it to an administrator.',
      'Until it is fixed, use the paper form. Nothing is lost: attendance still saves and sends.']],
    wrong: ['It came out somewhere else, or looks wrong', [
      'Wrong printer: click Start, type Printers, click Printers & scanners. Turn off "Let Windows manage my default printer". Click the station printer, then Set as default.',
      'Close Home Base and open it again with the shortcut. Then print another test page.',
      'Cut off, tiny or blank: open the station printer in the same list, click Printing preferences, and set the paper to Letter.']],
  };
  function draw(ask, steps) {
    const list = el('ul'); list.className = 'checks'; for (const [ok, t, fix] of facts()) { const li = el('li', '', ok ? 'good' : 'look'); li.append(el('b', ok ? 'OK' : 'LOOK'), el('span', t)); if (fix) li.append(el('small', fix)); list.append(li); }
    const kids = [el('h2', `Printer check, ${HOME}`), list], answer = (ok, next) => { read(); at.proof = { ok, time: Date.now() }; save(); draw('', next); };
    if (ask) { const d = el('div', '', 'ask'); d.append(el('p', `Go look at the printer. The page says ${ask}. Did it come out?`), button('Yes, it came out', () => answer(true)), button('Nothing came out', () => answer(false, 'none'), 'plain'), button('Wrong printer, or it looks wrong', () => answer(false, 'wrong'), 'plain')); kids.push(d); }
    if (steps) { const o = el('ol'); for (const s of STEPS[steps][1]) o.append(el('li', s)); kids.push(el('h3', STEPS[steps][0]), o); }
    const acts = el('div', '', 'acts'); acts.append(button(ask ? 'Print another test page' : 'Print a test page', test, ask ? 'plain' : ''), button('Close', () => box.close(), 'plain')); kids.push(acts); box.replaceChildren(...kids); box.scrollTop = 0;
  }
  async function test() {
    const t = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    await hand('', sheetOf('PRINTER TEST', HOME, `<p>Printed by this station's computer at <b>${t}</b>.</p><p>If you can read this, ATLAS 46 can print here. Press "Yes, it came out" on the screen.</p>`)); draw(t);
  }
  function open() { if (!box) { box = el('dialog'); box.id = 'printcheck'; document.body.append(box); } draw(); if (!box.open) box.showModal(); }
  /* One amber line on the first screen, only when printing here needs somebody. */
  function look() {
    read(); if (!note) { const home = document.getElementById('calllist'); if (!home) return; note = button('', open, 'big'); note.id = 'printlook'; note.hidden = true; home.before(note); }
    const how = recent.printers && recent.printers[st], why = recent.printers && !how ? `Printing is OFF for ${HOME}. Press here.` : how !== 'station' ? '' : at.proof && !at.proof.ok ? 'The test page did not come out. Press here to fix the printer.' : at.slow || at.broke ? 'Check the printer: a paper may not have printed. Press here.' : '';
    note.textContent = why; note.hidden = !why;
  }
  addEventListener('load', () => { const b = face(button('', open), 'printer', 'Printer check', 'Print a test page, fix a problem'); b.id = 'printertile'; (document.getElementById('morelinks') || document.body).append(b); });
  return { had, hand, look, open, facts };
})();
