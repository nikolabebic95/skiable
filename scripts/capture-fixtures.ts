// Saves a fresh snapshot of each status source as a test fixture:
//   npx tsx scripts/capture-fixtures.ts [resort-id ...]
// Writes resorts/<id>/fixtures/<key>.<ext>. Review the diff before committing.
import { writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { cliResorts, loadResortConfig, resortIds, RESORTS_DIR } from './lib/resorts.ts';
import { extensionFor, politeFetch } from './lib/http.ts';

const fetched = new Map<string, Awaited<ReturnType<typeof politeFetch>>>();

for (const id of resortIds(cliResorts())) {
  const cfg = loadResortConfig(id);
  const dir = join(RESORTS_DIR, id, 'fixtures');
  for (const src of cfg.status_sources) {
    const cacheKey = `${src.method ?? 'GET'} ${src.url} ${src.body ?? ''}`;
    let res = fetched.get(cacheKey);
    if (!res) {
      res = await politeFetch(src);
      fetched.set(cacheKey, res);
    }
    if (res.status >= 400) throw new Error(`${id}/${src.key}: HTTP ${res.status}`);
    for (const f of readdirSync(dir)) if (f.startsWith(`${src.key}.`)) unlinkSync(join(dir, f));
    const file = join(dir, `${src.key}.${extensionFor(res.contentType, res.body)}`);
    writeFileSync(file, res.body);
    console.log(`${id}/${src.key}: ${res.body.length} bytes -> ${file}`);
  }
}
