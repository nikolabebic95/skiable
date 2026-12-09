// One command to get a working local app: npm start
//   1. map extracts   (only if missing, or with --refresh; download skipped while the OpenSkiData build is unchanged)
//   2. live status    (one request per source; --fixtures uses the captured fixtures instead)
//   3. Vite dev server
// The base map and terrain load live from OpenFreeMap and Mapterhorn, so there's nothing else to fetch.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { cliResorts, PUBLIC_DIR, resortIds } from './lib/resorts.ts';
import { extractMap } from './extract-map.ts';
import { fetchStatus } from './fetch-status.ts';

const ids = resortIds(cliResorts());
const flags = new Set(process.argv.slice(2));
const missing = ids.filter((id) => !existsSync(join(PUBLIC_DIR, 'data', id, 'runs.geojson')));

if (flags.has('--refresh') || missing.length) {
  await extractMap(flags.has('--refresh') ? ids : missing);
} else {
  console.log('Map extracts present (use --refresh to rebuild)');
}
await fetchStatus(ids, { matchReport: true, fixtures: flags.has('--fixtures') });

const vite = spawn('npx', ['vite', '--host'], { stdio: 'inherit', shell: true });
vite.on('exit', (code) => process.exit(code ?? 0));
