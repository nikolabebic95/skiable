// Downloads OpenSkiData (at most once per daily build) and writes per-resort extracts:
//   app/public/data/<id>/runs.geojson, lifts.geojson, profiles.json, extract.json
// Usage: npm run extract [-- resort-id ...] [--force-download]
// Env SKIABLE_PREVIOUS_URL=https://<site> compares against the currently deployed extracts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cliResorts, loadResortConfig, PUBLIC_DIR, resortIds } from './lib/resorts.ts';
import { datasetPath, ensureOpenSkiData, osmIds, readFeatures, skiAreaIds, type OsdFeature } from './lib/openskidata.ts';
import { boundsOf, expandBBox, intersectsBBox, stripCoords, type BBox } from './lib/geo.ts';
import type { ProfilesFile, ResortConfig, RunProfile } from './lib/types.ts';
import { writeSiteIndex } from './lib/site-index.ts';
import { isMain } from './lib/cli.ts';

export interface ExtractInfo {
  resort: string;
  extracted_at: string;
  openskidata_build?: string;
  osm_data_timestamp?: string;
  ski_areas: { id: string; found: boolean; name?: string }[];
  counts: { runs: number; lifts: number; runs_in_resort: number; lifts_in_resort: number };
  /** Primary OSM id -> "kind|name|ref", used to detect changes between refreshes. */
  index: Record<string, string>;
  changes?: {
    compared_to: string | null;
    removed: { osm: string; was: string }[];
    added: { osm: string; now: string }[];
    renamed: { osm: string; was: string; now: string }[];
  };
}

interface Target {
  cfg: ResortConfig;
  areaHashes: Set<string>;
  scanBox: BBox;
  runs: OsdFeature[];
  lifts: OsdFeature[];
}

const RUN_PROPS = ['name', 'ref', 'difficulty', 'difficultyConvention', 'uses', 'grooming', 'gladed', 'lit', 'oneway', 'status'] as const;
const LIFT_PROPS = ['name', 'ref', 'liftType', 'status', 'access', 'oneway'] as const;

function slim(f: OsdFeature, keys: readonly string[], inResort: boolean, id: number): OsdFeature {
  const p: Record<string, unknown> = { osm: osmIds(f.properties) };
  for (const k of keys) if (f.properties[k] !== null && f.properties[k] !== undefined) p[k] = f.properties[k];
  if (f.properties.wikidataID) p.wikidata = f.properties.wikidataID;
  p.in_resort = inResort;
  return { type: 'Feature', id, geometry: { type: f.geometry.type, coordinates: stripCoords(f.geometry.coordinates) }, properties: p } as OsdFeature;
}

/**
 * OpenSkiData's elevation profile of a run line (heights sampled every ~25 m along it), kept out of runs.geojson
 * so the map doesn't carry it; the app loads it when a run is tapped.
 */
export function runProfile(f: OsdFeature): RunProfile | undefined {
  const ep = f.properties.elevationProfile as { heights?: unknown[]; resolution?: number } | null | undefined;
  if (f.geometry.type !== 'LineString' || !ep?.heights || ep.heights.length < 2 || !(Number(ep.resolution) > 0)) return undefined;
  if (!ep.heights.every((h) => typeof h === 'number' && Number.isFinite(h))) return undefined;
  return { r: Math.round(ep.resolution! * 1000) / 1000, h: (ep.heights as number[]).map((h) => Math.round(h * 10) / 10) };
}

/** Whether a feature of a ski area that several resorts share belongs to the one with this ski_area_part: by its middle, so to only one of them. */
export function inPart(coordinates: unknown, part: BBox | undefined): boolean {
  if (!part) return true;
  const [w, s, e, n] = boundsOf(coordinates);
  const x = (w + e) / 2, y = (s + n) / 2;
  return x >= part[0] && x < part[2] && y >= part[1] && y < part[3];
}

const COORD_RE = /"coordinates":\[+(-?[\d.]+),(-?[\d.]+)/;

async function scan(file: string, targets: Target[], kind: 'runs' | 'lifts') {
  const hashes = targets.flatMap((t) => [...t.areaHashes]);
  const prefilter = (line: string) => {
    if (hashes.some((h) => line.includes(h))) return true;
    const m = COORD_RE.exec(line);
    if (!m) return true;
    const x = +m[1], y = +m[2];
    return targets.some((t) => x >= t.scanBox[0] && x <= t.scanBox[2] && y >= t.scanBox[1] && y <= t.scanBox[3]);
  };
  for await (const f of readFeatures(file, prefilter)) {
    // Planned, proposed, disused and abandoned lifts aren't skiable; drawn without a status they'd stand out more than real ones.
    if (f.properties.status && f.properties.status !== 'operating') continue;
    const areaIds = ((f.properties.skiAreas ?? []) as { properties: { id: string } }[]).map((a) => a.properties.id);
    for (const t of targets) {
      const member = areaIds.some((a) => t.areaHashes.has(a)) && inPart(f.geometry.coordinates, t.cfg.ski_area_part);
      if (member || intersectsBBox(f.geometry.coordinates, t.cfg.bbox)) {
        (kind === 'runs' ? t.runs : t.lifts).push(member ? f : { ...f, properties: { ...f.properties, __context: true } });
      }
    }
  }
}

async function previousExtract(id: string, localFile: string): Promise<{ info: ExtractInfo; from: string } | null> {
  const base = process.env.SKIABLE_PREVIOUS_URL;
  if (base) {
    const url = `${base.replace(/\/$/, '')}/data/${id}/extract.json`;
    try {
      const res = await fetch(url);
      if (res.ok) return { info: (await res.json()) as ExtractInfo, from: url };
      console.warn(`  previous extract ${url}: HTTP ${res.status}`);
    } catch (e) {
      console.warn(`  previous extract ${url}: ${(e as Error).message}`);
    }
  }
  if (existsSync(localFile)) return { info: JSON.parse(readFileSync(localFile, 'utf8')) as ExtractInfo, from: 'local' };
  return null;
}

function diff(prev: ExtractInfo | null, index: Record<string, string>): NonNullable<ExtractInfo['changes']> {
  const out: NonNullable<ExtractInfo['changes']> = { compared_to: null, removed: [], added: [], renamed: [] };
  if (!prev) return out;
  for (const [osm, was] of Object.entries(prev.index)) {
    if (!(osm in index)) out.removed.push({ osm, was });
    else if (index[osm] !== was) out.renamed.push({ osm, was, now: index[osm] });
  }
  for (const [osm, now] of Object.entries(index)) if (!(osm in prev.index)) out.added.push({ osm, now });
  return out;
}

export async function extractMap(ids: string[], forceDownload = false): Promise<void> {
  const meta = await ensureOpenSkiData(forceDownload);
  const targets: Target[] = ids.map((id) => {
    const cfg = loadResortConfig(id);
    return { cfg, areaHashes: new Set(), scanBox: expandBBox(cfg.bbox, 0.05), runs: [], lifts: [] };
  });

  const areaInfo = new Map<string, ExtractInfo['ski_areas']>();
  for (const t of targets) areaInfo.set(t.cfg.id, t.cfg.ski_areas.map((id) => ({ id, found: false })));
  for await (const f of readFeatures(datasetPath('ski_areas'))) {
    const ids = skiAreaIds(f.properties);
    for (const t of targets) {
      for (const a of areaInfo.get(t.cfg.id)!) {
        if (ids.includes(a.id)) {
          a.found = true;
          a.name = f.properties.name;
          t.areaHashes.add(f.properties.id);
        }
      }
    }
  }

  console.log('Scanning runs ...');
  await scan(datasetPath('runs'), targets, 'runs');
  console.log('Scanning lifts ...');
  await scan(datasetPath('lifts'), targets, 'lifts');

  for (const t of targets) {
    const id = t.cfg.id;
    const dir = join(PUBLIC_DIR, 'data', id);
    mkdirSync(dir, { recursive: true });
    const missing = areaInfo.get(id)!.filter((a) => !a.found);
    if (missing.length) console.warn(`  ${id}: ski area(s) not found in OpenSkiData: ${missing.map((m) => m.id).join(', ')}`);

    let n = 0;
    const profiles: ProfilesFile = {};
    const runs = t.runs.map((f) => {
      const profile = runProfile(f);
      if (profile) profiles[n] = profile;
      return slim(f, RUN_PROPS, !f.properties.__context, n++);
    });
    const lifts = t.lifts.map((f) => slim(f, LIFT_PROPS, !f.properties.__context, n++));
    const index: Record<string, string> = {};
    for (const [kind, list] of [['run', runs], ['lift', lifts]] as const) {
      for (const f of list) {
        const osm = (f.properties.osm as string[])[0];
        if (osm && f.properties.in_resort) index[osm] = `${kind}|${f.properties.name ?? ''}|${f.properties.ref ?? ''}`;
      }
    }
    const prev = await previousExtract(id, join(dir, 'extract.json'));
    const changes = diff(prev?.info ?? null, index);
    changes.compared_to = prev?.from ?? null;

    const info: ExtractInfo = {
      resort: id,
      extracted_at: new Date().toISOString(),
      openskidata_build: meta.run?.finishedAt,
      osm_data_timestamp: meta.source?.openStreetMap?.dataTimestamp,
      ski_areas: areaInfo.get(id)!,
      counts: {
        runs: runs.length,
        lifts: lifts.length,
        runs_in_resort: runs.filter((f) => f.properties.in_resort).length,
        lifts_in_resort: lifts.filter((f) => f.properties.in_resort).length,
      },
      index,
      changes,
    };
    writeFileSync(join(dir, 'runs.geojson'), JSON.stringify({ type: 'FeatureCollection', features: runs }));
    writeFileSync(join(dir, 'lifts.geojson'), JSON.stringify({ type: 'FeatureCollection', features: lifts }));
    writeFileSync(join(dir, 'profiles.json'), JSON.stringify(profiles));
    writeFileSync(join(dir, 'extract.json'), JSON.stringify(info, null, 1));
    console.log(
      `  ${id}: ${info.counts.runs_in_resort}/${runs.length} runs, ${info.counts.lifts_in_resort}/${lifts.length} lifts (resort/in bbox)` +
        (prev ? `; vs previous: -${changes.removed.length} +${changes.added.length} ~${changes.renamed.length}` : ''),
    );
  }
  writeSiteIndex();
}

if (isMain(import.meta.url)) {
  await extractMap(resortIds(cliResorts()), process.argv.includes('--force-download'));
}
