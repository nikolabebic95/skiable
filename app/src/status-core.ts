// Pure status logic shared by the app and its tests: joining status to map features and freshness.
import type { Hours, ItemStatus, ResortStatus, RunConvention, StatusEntry } from '../../scripts/lib/types.ts';

export type { Hours, ItemStatus, ResortStatus, StatusEntry };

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
  difficultyConvention?: RunConvention;
  /** The convention the app uses for this run (see withConvention). */
  conv?: RunConvention;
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

/**
 * Copy of the collection with `st` (open | closed | unknown) set on every feature, from the last good status however
 * old. The time of day never changes how a feature is drawn; only the header and banners track closing time.
 */
export function annotate(fc: SkiCollection, status: ResortStatus | undefined): SkiCollection {
  const usable = status?.ok ? status : undefined;
  return {
    type: 'FeatureCollection',
    features: fc.features.map((f) => ({ ...f, properties: { ...f.properties, st: featureStatus(f.properties.osm ?? [], usable) } })),
  };
}

// ---------------------------------------------------------------- operating hours

/** Within this many minutes of closing the resort counts as "closing" (the header's hours line). */
export const CLOSING_SOON_MIN = 45;

export type HoursPhase = 'before' | 'open' | 'closing' | 'after';

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Local date (YYYY-MM-DD) and minutes since midnight at `now` in `tz`. */
export function localClock(now: number, tz: string): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(now))
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Hours in a status are for the local day it was fetched; on any other day they say nothing about today. */
export function hoursUsable(status: ResortStatus | undefined, now: number): boolean {
  if (!status?.ok || !status.timezone) return false;
  try {
    return localClock(Date.parse(status.fetched_at), status.timezone).date === localClock(now, status.timezone).date;
  } catch {
    return false; // unknown timezone
  }
}

/** An item's hours: its own, else its sector's, else the resort-wide ones (`resortWide` then says so). */
export function effectiveHours(item: StatusEntry, status: ResortStatus): { hours: Hours; resortWide: boolean } | undefined {
  if (item.hours) return { hours: item.hours, resortWide: false };
  const all = status.hours ?? [];
  const h = (item.sector && all.find((x) => x.sector === item.sector)) || all.find((x) => !x.sector);
  return h ? { hours: h, resortWide: true } : undefined;
}

/** The widest hours over a feature's items (a run reported in segments is open while any segment is). */
export function featureHours(osm: string[], status: ResortStatus | undefined): { hours: Hours; resortWide: boolean } | undefined {
  if (!status) return undefined;
  const found = itemsForFeature(osm, status)
    .map((it) => effectiveHours(it, status))
    .filter((x): x is { hours: Hours; resortWide: boolean } => !!x);
  if (!found.length) return undefined;
  const later = (a?: string, b?: string) => (!a ? b : !b ? a : toMin(a) >= toMin(b) ? a : b);
  const hours = found.slice(1).reduce<Hours>(
    (w, { hours: h }) => ({
      opens: toMin(h.opens) < toMin(w.opens) ? h.opens : w.opens,
      closes: later(w.closes, h.closes)!,
      last_ascent: later(w.last_ascent, h.last_ascent),
      note: w.note === h.note ? w.note : undefined,
    }),
    { ...found[0].hours },
  );
  if (!hours.last_ascent) delete hours.last_ascent;
  if (!hours.note) delete hours.note;
  return { hours, resortWide: found.every((f) => f.resortWide) };
}

export function hoursPhase(h: Hours, minutes: number): HoursPhase {
  if (minutes < toMin(h.opens)) return 'before';
  const left = toMin(h.closes) - minutes;
  if (left <= 0) return 'after';
  return left <= CLOSING_SOON_MIN ? 'closing' : 'open';
}

/** "25 min", "1 h", "1 h 10". */
export function duration(min: number): string {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`;
}

/** "08:30–16:00 · last ascent 15:30" (the last ascent only when it differs from closing). */
export function hoursText(h: Hours): string {
  return `${h.opens}–${h.closes}${h.last_ascent && h.last_ascent !== h.closes ? ` · last ascent ${h.last_ascent}` : ''}`;
}

/** Status chip text for an open feature with today's hours: "Open until 16:00", "Opens 08:30". */
export function openChipText(h: Hours, minutes: number): string {
  switch (hoursPhase(h, minutes)) {
    case 'before':
      return `Opens ${h.opens}`;
    case 'after':
      // Still reported open today: useful for planning, so it isn't presented as closed.
      return `Open today · until ${h.closes}`;
    default:
      return `Open until ${h.closes}`;
  }
}

/** When the resort's last lifts close today (latest closing over its sectors), for the header and the banner. */
export function resortClosing(status: ResortStatus | undefined, now: number): { opens: string; closes: string; minutesLeft: number; phase: HoursPhase } | undefined {
  if (!status?.hours?.length || !hoursUsable(status, now)) return undefined;
  const { minutes } = localClock(now, status.timezone!);
  const opens = status.hours.reduce((a, h) => (toMin(h.opens) < toMin(a) ? h.opens : a), status.hours[0].opens);
  const closes = status.hours.reduce((a, h) => (toMin(h.closes) > toMin(a) ? h.closes : a), status.hours[0].closes);
  return { opens, closes, minutesLeft: toMin(closes) - minutes, phase: hoursPhase({ opens, closes }, minutes) };
}

export type Freshness = 'fresh' | 'kept' | 'stale' | 'expired' | 'unavailable' | 'no-source' | 'none';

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

/**
 * The resorts whose area ([west, south, east, north]) is in the map's view or within a quarter of a screen of it,
 * so that short pans find them loaded. Views may lie past ±180° longitude, where the map repeats.
 */
export function resortsInView<T extends { bbox: [number, number, number, number] }>(resorts: T[], [west, south, east, north]: [number, number, number, number]): T[] {
  const dx = (east - west) / 4;
  const dy = (north - south) / 4;
  return resorts.filter(({ bbox: [w, s, e, n] }) => n >= south - dy && s <= north + dy && [-360, 0, 360].some((k) => e + k >= west - dx && w + k <= east + dx));
}

/** Whether this is the daytime status, kept on purpose while the resort is closed for the night. In the morning it's just old. */
function keptForNight(status: ResortStatus, now: number): boolean {
  return !!status.kept && now < Date.parse(status.kept.until);
}

/** When this copy was made, to tell which of two is newer: a kept or carried-over status is newer than its `fetched_at`. */
export function copyTime(status: ResortStatus): number {
  return Math.max(...[status.fetched_at, status.failed_at, status.kept?.since].map((t) => (t ? Date.parse(t) : 0)));
}

export function freshness(status: ResortStatus | undefined, now = Date.now()): Freshness {
  if (!status) return 'none';
  if (!status.ok) return 'unavailable';
  if (status.no_source) return 'no-source';
  if (keptForNight(status, now)) return 'kept';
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
