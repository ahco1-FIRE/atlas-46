// The One Map lock. Every ATLAS app opens the same map from app/atlas-map.js. tools/build.mjs runs this first, and GitHub runs that before every publish, so a copy of the map can never go live.
import { readFileSync, readdirSync } from 'node:fs';
const MAP = 'atlas-map.js', ENGINE = 'plans-map.js', READERS = [MAP, 'plans-core.js', 'plans-open.js'];
const RULES = [
  [/\bPlanMap\s*\(/, [MAP], 'starts its own map. Open it with ATLASMAP.open()'],
  [/\bPLANS\s*\.\s*(open|join)\s*\(/, READERS, 'reads the directory by itself. Use ATLASMAP.book()'],
  [/['"`](index|map|open|photos|lines)\.json['"`]|['"`](heights|photo-\w+)\.bin['"`]/, [MAP], 'reads the map data by itself. Use ATLASMAP'],
  [/\b(LAYERS|KIND|SYMBOLS?|TINTS?|VIEWS)\s*=\s*[[{]|\bshape\s*:\s*['"`]|,\s*['"`](square|triangle|circle|hydrant)['"`]\s*,/, [MAP, ENGINE], 'has its own list of layers or symbols. They live in atlas-map.js'],
  [/['"`]atlas46-(show\d*|view|sun|photo)['"`]/, [MAP], 'keeps its own layer, view or Sun choice. Use ATLASMAP.layers, views or sun'],
  [/leaflet|maplibre|mapbox|openlayers|google\.maps|maps\.google(apis)?\.com\/maps\/api|tile\.openstreetmap|arcgisonline|js\.arcgis|\bcesium\b/i, [], 'uses an outside map library or map picture service']
];
/* Comments may talk about anything. Only code counts. */
const bare = s => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
export function broken(root) {
  const out = [];
  for (const f of readdirSync(root, { recursive: true }).map(String).filter(f => /\.(js|mjs|html)$/.test(f) && f !== 'sw.js' && !/^fonts\/|\.min\.js$/.test(f)).sort()) {
    const s = bare(readFileSync(root + f, 'utf8')); for (const [look, may, why] of RULES) { const hit = !may.includes(f) && look.exec(s); if (hit) out.push(`${f} ${why}. Found: ${hit[0].trim()}`); }
    if (f.endsWith('.html') && s.includes(`"${ENGINE}"`) && !s.includes(`"${MAP}"`)) out.push(`${f} loads the drawing engine without ${MAP}`);
  }
  return out;
}
