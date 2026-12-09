import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { RawResponses } from './types.ts';
import { RESORTS_DIR } from './resorts.ts';

/** Loads resorts/<id>/fixtures/<key>.* as RawResponses (for offline parser tests). */
export function loadFixtures(id: string): RawResponses {
  const dir = join(RESORTS_DIR, id, 'fixtures');
  const raw: RawResponses = {};
  for (const f of readdirSync(dir)) {
    const key = f.replace(/\.[^.]+$/, '');
    raw[key] = readFileSync(join(dir, f), 'utf8');
  }
  return raw;
}
