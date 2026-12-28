import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { USER_AGENT } from './http.ts';
import { CACHE_DIR, MAIN_CHECKOUT } from './resorts.ts';

export const OSD_BASE = 'https://tiles.openskimap.org';
export const OSD_DIR = join(CACHE_DIR, 'openskidata');
export const DATASETS = ['ski_areas', 'runs', 'lifts'] as const;
export type Dataset = (typeof DATASETS)[number];

export interface OsdMetadata {
  formatVersion?: string;
  run?: { finishedAt?: string };
  source?: { openStreetMap?: { dataTimestamp?: string } };
}

export function datasetPath(ds: Dataset): string {
  return join(OSD_DIR, `${ds}.geojson`);
}

/**
 * Downloads the worldwide GeoJSON datasets unless the cached copy is from the same
 * daily build (OpenSkiData allows automated downloads at most once per day). A git worktree uses the main
 * checkout's copy whatever its age, so parallel worktrees don't replace files another one is reading.
 */
export async function ensureOpenSkiData(force = false): Promise<OsdMetadata> {
  mkdirSync(OSD_DIR, { recursive: true });
  const cachedMetaFile = join(OSD_DIR, 'metadata.json');
  const cached = existsSync(cachedMetaFile) ? (JSON.parse(readFileSync(cachedMetaFile, 'utf8')) as OsdMetadata) : null;
  const haveAll = DATASETS.every((ds) => existsSync(datasetPath(ds)));
  if (MAIN_CHECKOUT && !force && haveAll && cached) {
    console.log(`OpenSkiData: using build ${cached.run?.finishedAt} from ${OSD_DIR}`);
    return cached;
  }
  const metaRes = await fetch(`${OSD_BASE}/metadata.json`, { headers: { 'User-Agent': USER_AGENT } });
  if (!metaRes.ok) throw new Error(`metadata.json: HTTP ${metaRes.status}`);
  const metaText = await metaRes.text();
  const meta = JSON.parse(metaText) as OsdMetadata;
  if (!force && haveAll && cached?.run?.finishedAt === meta.run?.finishedAt) {
    console.log(`OpenSkiData: cached build ${meta.run?.finishedAt} is current, not downloading`);
    return meta;
  }
  for (const ds of DATASETS) {
    const url = `${OSD_BASE}/geojson/${ds}.geojson`;
    console.log(`Downloading ${url} ...`);
    const t0 = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Accept-Encoding': 'gzip' } });
    if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`);
    const tmp = `${datasetPath(ds)}.${process.pid}.part`;
    await pipeline(Readable.fromWeb(res.body as import('node:stream/web').ReadableStream), createWriteStream(tmp));
    renameSync(tmp, datasetPath(ds));
    console.log(`  done in ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  writeFileSync(cachedMetaFile, metaText);
  return meta;
}

export interface OsdFeature {
  type: 'Feature';
  geometry: { type: string; coordinates: unknown };
  properties: Record<string, any>;
}

/**
 * Iterates features of an OpenSkiData GeoJSON file. The files are written one feature
 * per line, so a cheap substring `prefilter` can skip most lines before JSON.parse.
 */
export async function* readFeatures(file: string, prefilter?: (line: string) => boolean): AsyncGenerator<OsdFeature> {
  const rl = createInterface({ input: createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 20 }), crlfDelay: Infinity });
  let sawFeature = false;
  for await (let line of rl) {
    if (!line.startsWith('{') || line.slice(0, 60).includes('FeatureCollection')) continue;
    sawFeature = true;
    if (prefilter && !prefilter(line)) continue;
    if (line.endsWith(',')) line = line.slice(0, -1);
    yield JSON.parse(line) as OsdFeature;
  }
  if (!sawFeature) {
    throw new Error(`${file}: no line-delimited features found; the OpenSkiData file layout may have changed`);
  }
}

/** The ids resort.yaml can name a ski area by: its OpenStreetMap ids, and "skimap.org/510" for its Skimap.org one. */
export function skiAreaIds(props: Record<string, any>): string[] {
  const skimap = ((props.sources ?? []) as { type: string; id: string | number }[]).filter((s) => s.type === 'skimap.org');
  return [...osmIds(props), ...skimap.map((s) => `skimap.org/${s.id}`)];
}

export function osmIds(props: Record<string, any>): string[] {
  return ((props.sources ?? []) as { type: string; id: string | number }[])
    .filter((s) => s.type === 'openstreetmap')
    .map((s) => String(s.id));
}
