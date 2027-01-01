/* The AHCO1 run number: two numbers for the year, a dash, four numbers. 27-0003. Nobody has to remember that: the box already shows "27-0" and takes three digits.
   The year is the year of the call. A fourth digit still fits, for a year with more than 999 calls.
   RUNNO.box(input, year) turns an ordinary input into that box. From then on input.value reads and writes the whole number, and only the screen shows the short one. */
const RUNNO = {
  full(text, yy) { const t = String(text || '').trim(), m = /^(\d\d)[\s\/.-]+(\d{1,5})$/.exec(t) || /^()(\d{1,4})$/.exec(t) || new RegExp(`^(${yy})(\\d{4,5})$`).exec(t); return m && +m[2] ? `${m[1] || yy}-${String(+m[2]).padStart(4, '0')}` : t; },
  box(input, year) {
    const own = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'), raw = () => own.get.call(input).trim(), wrap = document.createElement('span'), head = document.createElement('b'); let other = '';
    wrap.className = 'runno'; input.before(wrap); wrap.append(head, input); input.inputMode = 'numeric'; input.maxLength = 10; input.autocomplete = 'off'; input.placeholder = '3 digits'; input.setAttribute('aria-label', 'Run number, last three digits');
    const yy = () => other || year(), draw = () => { const t = raw(); if (!t) other = ''; head.textContent = !t || /^\d{1,3}$/.test(t) ? yy() + '-0' : /^\d{4}$/.test(t) ? yy() + '-' : ''; };
    const set = v => { const m = /^(\d\d)-(\d{4,5})$/.exec(RUNNO.full(v, year())); other = m && m[1] !== year() ? m[1] : ''; own.set.call(input, m ? String(+m[2]).padStart(3, '0') : String(v || '')); draw(); };
    Object.defineProperty(input, 'value', { configurable: true, get: () => RUNNO.full(raw(), yy()), set });
    input.addEventListener('input', draw); input.addEventListener('change', () => set(RUNNO.full(raw(), yy()))); draw(); return draw;
  },
};
