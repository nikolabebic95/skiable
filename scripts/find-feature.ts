// Dev helper for writing matching.yaml overrides: lists map features whose name or ref contains
// the given text, with their OSM ids. Usage: npm run find -- <resort> <text> [lift|run]
import { loadMapFeatures } from './fetch-status.ts';
import { canonicalName } from './lib/match.ts';

const [id, text, kind] = process.argv.slice(2);
if (!id || !text) {
  console.error('Usage: npm run find -- <resort> <text> [lift|run]');
  process.exit(2);
}
const q = canonicalName(text);
for (const f of loadMapFeatures(id)) {
  if (kind && f.kind !== kind) continue;
  const hay = canonicalName(`${f.ref ?? ''} ${f.name ?? ''}`);
  if (!hay.includes(q)) continue;
  const ways = f.osm.filter((o) => !o.startsWith('relation/'));
  console.log(`${f.kind}\t[${f.ref ?? ''}]\t${f.name ?? ''}\t${(ways.length ? ways : f.osm).join(' ')}${f.in_resort ? '' : '\t(outside ski area)'}${f.uses ? `\t${f.uses.join(',')}` : ''}`);
}
