// Run after any change: node tools/build.mjs   (rebuilds the list of files each tablet stores)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { broken } from './onemap.mjs';
const root = new URL('../app/', import.meta.url).pathname;
const bad = broken(root); if (bad.length) { console.error('STOPPED. This breaks the One Map rule:\n' + bad.map(b => '  ' + b).join('\n')); process.exit(1); }
/* The papers are described once, in the receiver. */
const gs = readFileSync(new URL('../receiver/Code.gs', import.meta.url), 'utf8'), cutAt = [gs.indexOf('/* ==== PAGES'), gs.indexOf('/* ==== END PAGES')]; if (cutAt[0] < 0 || cutAt[1] < 0) throw new Error('The PAGES part of receiver/Code.gs is missing');
writeFileSync(root + 'pages.js', "/* Built by tools/build.mjs from receiver/Code.gs. Do not edit by hand. */\n'use strict';\n" + gs.slice(cutAt[0], cutAt[1]));
/* The Admin panel is written once, in app/office.js. Master Control is a page on its own, so it carries a copy. */
const mc = new URL('../control/ATLAS 46 Master Control.html', import.meta.url), page = readFileSync(mc, 'utf8'), from = '/* OFFICE GOES HERE */\n', to = '/* OFFICE ENDS HERE */', x = page.indexOf(from), y = page.indexOf(to); if (x < 0 || y < x) throw new Error('Master Control lost its place for the Admin panel');
const whole = page.slice(0, x + from.length) + readFileSync(root + 'office.js', 'utf8') + page.slice(y); if (whole !== page) writeFileSync(mc, whole);
const skip = new Set(['sw.js', 'ping.txt', '.nojekyll', 'fonts/LICENSE.txt', 'fonts/JSPDF-LICENSE.txt', 'fonts/PDF-LIB-LICENSE.txt', 'install.html', 'install.js', 'install-qr.svg']);
const list = readdirSync(root, { recursive: true, withFileTypes: true }).filter(d => d.isFile())
  .map(d => (d.parentPath + '/' + d.name).replace(/\/+/g, '/').slice(root.length)).filter(p => !skip.has(p)).sort();
const files = list.map(p => [p === 'index.html' ? './' : p, 'sha256-' + createHash('sha256').update(readFileSync(root + p)).digest('base64')]);
const version = readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim();
const stamp = version + '-' + createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 8);
writeFileSync(root + 'sw.js', readFileSync(new URL('./sw.template.js', import.meta.url), 'utf8')
  .replace('__VERSION__', version).replace('__STAMP__', stamp).replace('__FILES__', () => JSON.stringify(files, null, 1))
  .replace('__ENGINE__', () => readFileSync(root + 'sync.js', 'utf8').replace("'use strict';\n", '')));
console.log(`Built ${stamp}: ${files.length} files stored on each tablet`);
