// Proves that typing an address never opens a different one. Made-up roads. Run: node tests/find.mjs
import { readFileSync } from 'node:fs';
globalThis.self = globalThis; (0, eval)(readFileSync(new URL('../app/plans-core.js', import.meta.url), 'utf8'));
let fails = 0; const check = (n, ok, saw) => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', n, '| saw:', JSON.stringify(saw)); };
const streets = ['County Route 635', 'Old Highway 99', 'Sample Avenue', 'Sampler Avenue', 'Main Street', 'Sample Hill Road', 'Twin Road East'], rows = [['33', 0, 1], ['33', 1, 0], ['31', 1, 0], ['12', 2, 0], ['2', 3, 0], ['10', 4, 0], ['10', 4, 1], ['9', 5, 0], ['5', 6, 0]];
const D = { from: [-74.9, 40.6], size: [1300, 1000], towns: ['Sampleton Township', 'Otherton Township'], streets, kinds: [], facts: [], items: [], zones: [], plans: [], docs: [], hydrants: [], also: [['Route 173', 'Old Highway 99', 'Sampleton Township']], places: { n: rows.map(r => r[0]), s: rows.map(r => r[1]), t: rows.map(r => r[2]), x: rows.map((_, i) => i * 50 + 50), y: rows.map(() => 100), f: rows.map(() => -1), u: {}, l: {} } };
const b = PLANS.open(D), top = q => { const r = b.search(q)[0]; return r ? { at: r.place >= 0 ? b.address(r.place) + ', ' + b.townOf(r.place) : '', sure: b.exact(q, r, b.search(q)) } : null; };
let t = top('10 Main Street, Otherton Township'); check('the town that was typed decides', t.sure && t.at === '10 Main Street, Otherton Township', t);
t = top('33 Route 173, Sampleton Township'); check('a road known by a route number opens under its street name', t && t.sure && t.at.startsWith('33 Old Highway 99, Sampleton'), t);
t = top('33 Rt 173'); check('a route number is never swapped for another route', t && !t.at.includes('635'), t);
t = top('2 Sample Avenue'); check('a number that is not on the list is never sure', !t || !t.sure, t);
t = top('9 Sample Road'); check('a street whose name only contains what was typed is not the same street', !t || !t.sure, t);
t = top('5 twin rd east sampleton township'); check('short spelling with a direction and a town still opens', t && t.sure, t); t = top('5 Twin Road West'); check('East is not West', !t || !t.sure, t);
t = top('2 sampl'); check('part of a street name still opens when it can only be one house', t && t.sure && t.at.startsWith('2 Sampler Avenue'), t);
t = top('12 Sample Avenue'); check('a real address is sure', t && t.sure && t.at.startsWith('12 Sample Avenue'), t);
let bad = []; for (let j = 0; j < b.N; j++) { const q = `${b.address(j)}, ${b.townOf(j)}`, r = b.search(q)[0]; if (!r || r.place !== j || !b.exact(q, r)) bad.push(q); } check('every address on the list finds itself', !bad.length, bad);
console.log('RESULT:', fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
