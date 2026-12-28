// Run after any change: node tools/build.mjs   (rebuilds the list of files each tablet stores)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../app/', import.meta.url).pathname;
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
