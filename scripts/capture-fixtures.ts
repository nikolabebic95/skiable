// Saves a fresh snapshot of each status source as a test fixture:
//   npx tsx scripts/capture-fixtures.ts [resort-id ...]
// Writes resorts/<id>/fixtures/<key>.<ext>. Review the diff before committing.
import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { cliResorts, loadResortConfig, resortIds, RESORTS_DIR } from './lib/resorts.ts';
import { extensionFor, fetchSource, type FetchResult } from './lib/http.ts';

const fetched = new Map<string, FetchResult>();

for (const id of resortIds(cliResorts())) {
  const cfg = loadResortConfig(id);
  const dir = join(RESORTS_DIR, id, 'fixtures');
  mkdirSync(dir, { recursive: true });
  for (const { fixture_url, ...source } of cfg.status_sources) {
    const src = { ...source, url: fixture_url ?? source.url };
    const cacheKey = `${src.method ?? 'GET'} ${src.url} ${src.body ?? ''}`;
    let res = fetched.get(cacheKey);
    if (!res) {
      res = await fetchSource(src);
      fetched.set(cacheKey, res);
    }
    if (res.status >= 400) throw new Error(`${id}/${src.key}: HTTP ${res.status}`);
    for (const f of readdirSync(dir)) if (f.startsWith(`${src.key}.`)) unlinkSync(join(dir, f));
    const file = join(dir, `${src.key}.${extensionFor(res.contentType, res.body)}`);
    writeFileSync(file, res.body);
    console.log(`${id}/${src.key}: ${res.body.length} bytes -> ${file}`);
  }
}
