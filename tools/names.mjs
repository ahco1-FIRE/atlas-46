// Puts public business names on the addresses they match, using the app's own address reader. Called by preplans.py.
import { readFileSync, writeFileSync } from 'node:fs'; import vm from 'node:vm';
const [, , out, from] = process.argv, D = JSON.parse(readFileSync(out)), ctx = vm.createContext({ self: {}, console });
vm.runInContext(readFileSync(new URL('../app/plans-core.js', import.meta.url), 'utf8'), ctx);
const N = D.places.n.length, book = ctx.self.PLANS.open(JSON.parse(JSON.stringify(D))), list = [], seen = new Set(); let far = 0, homes = 0, weak = 0;
const tel = p => (/^\+1(\d{3})(\d{3})(\d{4})$/.exec((p.phones || [])[0] || '') || []).slice(1).join('-');
const word = s => String(s || '').replace(/_/g, ' '), same = s => s.toLowerCase().replace(/\b(the|inc|llc|co|corp|pc|pa)\b|[^a-z0-9]/g, '');
for (const f of JSON.parse(readFileSync(from)).features.sort((a, b) => b.properties.confidence - a.properties.confidence)) {
  const p = f.properties, a = (p.addresses || [{}])[0].freeform, name = p.names && p.names.primary; if (!name || !a) continue;
  if (p.confidence < .75 || /closed/.test(p.operating_status || '')) { weak++; continue; }
  const [lng, lat] = f.geometry.coordinates, x = Math.round((lng - D.from[0]) * 1e5), y = Math.round((lat - D.from[1]) * 1e5);
  const plain = a.replace(/[,#].*$/, '').replace(/\s+(suite|ste|unit|bldg|building|floor|fl|apt|rm|room)\b.*$/i, '').trim(), j = book.door(plain, x, y, 800);
  if (j < 0 || j >= N) {
    /* No such address in the state list. It keeps its own spot if it is inside the map and the closest building is not a house. */
    const c = book.closest(x, y, 150), use = c >= 0 && c < N && D.places.f[c] >= 0 ? D.facts[D.places.f[c]][0] : '', k = 's' + same(name).slice(0, 14) + Math.round(x / 300) + Math.round(y / 300);
    if (x < 0 || y < 0 || x > D.size[0] || y > D.size[1] || !/^(Commercial|Industrial|Public|Church|Other school)/.test(use) || seen.has(k)) { far++; continue; }
    seen.add(k); list.push([-1, name.trim(), word(p.basic_category), tel(p), a, x, y]); continue;
  }
  const use = D.places.f[j] >= 0 ? D.facts[D.places.f[j]][0] : ''; if (/^Home/.test(use)) { homes++; continue; } /* a business run from someone's house stays private */
  const k = j + '|' + same(name).slice(0, 14); if (seen.has(k)) continue; seen.add(k);
  const unit = (/\b(?:suite|ste|unit|bldg|building)\.?\s*#?\s*([\w-]+)|#\s*([\w-]+)/i.exec(a) || []).slice(1).find(Boolean) || '';
  list.push([j, name.trim(), word(p.basic_category), tel(p), unit]);
}
D.names = list.sort((a, b) => a[0] - b[0]); writeFileSync(out, JSON.stringify(D)); console.log(`Business names: ${list.length} on ${new Set(list.map(r => r[0])).size} addresses, ${list.filter(r => r[0] < 0).length} of them a spot only. Left out: ${weak} doubtful or closed, ${far} with no matching address, ${homes} at homes`);
