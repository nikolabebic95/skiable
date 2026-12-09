// Pure status logic shared by the app and its tests: joining status to map features and freshness.
import type { ItemStatus, ResortStatus, StatusEntry } from '../../scripts/lib/types.ts';

export type { ItemStatus, ResortStatus, StatusEntry };

/** Refetch on open / foreground only when the cached status is older than this. */
export const REFRESH_AFTER_MS = 15 * 60_000;
/** Show a stale warning after this. */
export const STALE_AFTER_MS = 30 * 60_000;
/** Older than this the freshness pill turns red. The status is still drawn: it's the last known one, labelled with its age. */
export const EXPIRED_AFTER_MS = 12 * 60 * 60_000;

export interface SkiProps {
  osm: string[];
  name?: string;
  ref?: string;
  difficulty?: string;
  uses?: string[];
  grooming?: string;
  gladed?: boolean;
  liftType?: string;
  in_resort?: boolean;
  [k: string]: unknown;
}

export interface SkiFeature {
  type: 'Feature';
  id?: number | string;
  geometry: { type: string; coordinates: unknown };
  properties: SkiProps;
}

export interface SkiCollection {
  type: 'FeatureCollection';
  features: SkiFeature[];
}

/** Way ids first: route relations span several runs, so a relation id is only a fallback. */
export function lookupOrder(osm: string[]): string[] {
  return [...osm.filter((id) => !id.startsWith('relation/')), ...osm.filter((id) => id.startsWith('relation/'))];
}

const RANK: Record<ItemStatus, number> = { open: 2, closed: 1, unknown: 0 };

/** All status items joined to a feature (several when a source lists one run in segments). */
export function itemsForFeature(osm: string[], status: ResortStatus | undefined): StatusEntry[] {
  if (!status?.ok) return [];
  const index = osmIndex(status);
  for (const id of lookupOrder(osm)) {
    const hits = index.get(id);
    if (hits?.length) return hits.map((i) => status.items[i]);
  }
  return [];
}

const indexCache = new WeakMap<ResortStatus, Map<string, number[]>>();
function osmIndex(status: ResortStatus): Map<string, number[]> {
  let index = indexCache.get(status);
  if (!index) {
    index = new Map();
    status.items.forEach((item, i) => {
      for (const id of item.osm_ids) {
        const list = index!.get(id) ?? [];
        list.push(i);
        index!.set(id, list);
      }
    });
    indexCache.set(status, index);
  }
  return index;
}

/** The status drawn for a feature: the "most open" of its items, or unknown. */
export function featureStatus(osm: string[], status: ResortStatus | undefined): ItemStatus {
  const items = itemsForFeature(osm, status);
  if (!items.length) return 'unknown';
  return items.reduce<ItemStatus>((best, it) => (RANK[it.status] > RANK[best] ? it.status : best), items[0].status);
}

/** Copy of the collection with `st` (open | closed | unknown) set on every feature, from the last good status however old. */
export function annotate(fc: SkiCollection, status: ResortStatus | undefined): SkiCollection {
  const usable = status?.ok ? status : undefined;
  return {
    type: 'FeatureCollection',
    features: fc.features.map((f) => ({ ...f, properties: { ...f.properties, st: featureStatus(f.properties.osm ?? [], usable) } })),
  };
}

export type Freshness = 'fresh' | 'stale' | 'expired' | 'unavailable' | 'none';

/**
 * Joins annotated collections from several resorts into one. Neighbouring resorts' extracts overlap, so the same
 * OSM feature can appear in more than one; each is kept from the one resort that knows most about it (best status,
 * then the resort it belongs to), along with every copy that resort has of it. Features get `resort` set.
 */
export function mergeResorts(parts: { resort: string; fc: SkiCollection }[]): SkiCollection {
  const key = (f: SkiFeature) => (f.properties.osm ?? []).join(',');
  const score = (f: SkiFeature) => RANK[(f.properties.st as ItemStatus) ?? 'unknown'] * 2 + (f.properties.in_resort ? 1 : 0);
  const best = new Map<string, { resort: string; score: number }>();
  for (const { resort, fc } of parts) {
    for (const f of fc.features) {
      const k = key(f);
      const s = score(f);
      const cur = best.get(k);
      if (!cur || s > cur.score) best.set(k, { resort, score: s });
    }
  }
  const features: SkiFeature[] = [];
  for (const { resort, fc } of parts) {
    for (const f of fc.features) {
      if (!key(f) || best.get(key(f))?.resort === resort) features.push({ ...f, properties: { ...f.properties, resort } });
    }
  }
  return { type: 'FeatureCollection', features };
}

export function freshness(status: ResortStatus | undefined, now = Date.now()): Freshness {
  if (!status) return 'none';
  if (!status.ok) return 'unavailable';
  const age = now - Date.parse(status.fetched_at);
  if (age >= EXPIRED_AFTER_MS) return 'expired';
  return age >= STALE_AFTER_MS + (status.refresh_minutes ?? 0) * 60_000 ? 'stale' : 'fresh';
}

export function needsRefresh(status: ResortStatus | undefined, lastCheck: number, now = Date.now()): boolean {
  if (!status) return true;
  // A scraper that failed or a job that hasn't run yet: don't re-ask more than every couple of minutes.
  if (now - lastCheck < 2 * 60_000) return false;
  return now - Date.parse(status.fetched_at) > REFRESH_AFTER_MS;
}

export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${min % 60} min ago`;
  return `${Math.floor(h / 24)} d ago`;
}
