import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadResortConfig, PUBLIC_DIR, resortIds } from './resorts.ts';
import type { ResortIndexEntry } from './types.ts';

/** Writes app/public/data/resorts.json from the resort folders. */
export function writeSiteIndex(): ResortIndexEntry[] {
  const entries: ResortIndexEntry[] = resortIds().map((id) => {
    const cfg = loadResortConfig(id);
    const dir = join(PUBLIC_DIR, 'data', id);
    const extractFile = join(dir, 'extract.json');
    const extracted_at = existsSync(extractFile)
      ? (JSON.parse(readFileSync(extractFile, 'utf8')) as { extracted_at: string }).extracted_at
      : undefined;
    return {
      id,
      name: cfg.name,
      search_names: cfg.search_names,
      country: cfg.country,
      bbox: cfg.bbox,
      center: cfg.center,
      zoom: cfg.zoom,
      run_convention: cfg.run_convention,
      website: cfg.website,
      extracted_at,
    };
  });
  mkdirSync(join(PUBLIC_DIR, 'data'), { recursive: true });
  writeFileSync(join(PUBLIC_DIR, 'data', 'resorts.json'), JSON.stringify({ generated_at: new Date().toISOString(), resorts: entries }, null, 1));
  return entries;
}
