import type { Hours, ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { hoursLookup } from '../../scripts/lib/hours.ts';

// The Intermaps JSON feed behind many Alpine resorts' interactive maps: https://winter.intermaps.com/<resort>/data?lang=en
// Shape (abridged):
//   { lifts:  [{ id: "L_42124", number: null, status, popup: { title: "106 Korer", number, subtitle: "Mono-cable gondola", status } }],
//     slopes: [{ id: "R_42149", number: null, status, popup: { title: "6 Plateau", subtitle: "Slopes, Easy" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` (pistes and ski routes) are read; `routes` (hiking, toboggan runs, cross-country, ...) and
// `pois` (huts, webcams, ...) are ignored, except the points of interest an adapter asks for (`runPois`).
//
// Status mapping (Intermaps codes, case-insensitive):
//   open                                          -> open
//   closed, in_preparation, out_of_order, ...     -> closed (anything matching /clos|prep|out_of/)
//   unknown, missing or any other code            -> unknown

export interface IntermapsItem {
  id?: string;
  number?: string | null;
  status?: string;
  subtitle?: string;
  searchdesc?: string;
  popup?: {
    'lynx-type'?: string;
    title?: string;
    number?: string | null;
    subtitle?: string;
    status?: string;
    info?: { 'opening-hours-from'?: string; 'opening-hours-to'?: string };
    searchdesc?: string;
  };
}

export interface IntermapsFeed {
  lifts: IntermapsItem[];
  slopes: IntermapsItem[];
  /** By category id. */
  pois?: Record<string, IntermapsItem[]>;
  /** Local time without an offset. */
  lastUpdate?: string;
}

type ReadNumber = (title: string, item: IntermapsItem) => string | undefined;

export interface IntermapsOptions {
  /** Default: the number the title starts with ("5a Moserabfahrt" -> 5a). */
  runNumber?: ReadNumber;
  /** Default: none, because a number leading a lift's title is often its seat count ("10 EUB Gefrorene Wand"). */
  liftNumber?: ReadNumber;
  /** Items whose subtitle matches are dropped. Replaces NON_SKI. */
  nonSki?: RegExp;
  /** Drops further items. */
  skip?: (title: string, kind: ItemKind, status: ItemStatus, item: IntermapsItem) => boolean;
  /** Removes markers from a title; whitespace is already collapsed, but not yet trimmed. */
  cleanTitle?: (title: string) => string;
  sector?: (kind: ItemKind, number: string | undefined, title: string) => string | undefined;
  /** For feeds that list a run once per segment: items with the same title become one, open when any of them is. */
  mergeSegments?: boolean;
  /**
   * For feeds where several runs share a number but not a status (a piste and a ski route both called 41): each gets its
   * feed id added ("41 R_32756"), so none is matched by number and matching.yaml says which is which.
   */
  splitRepeats?: boolean;
  /** Points of interest to list as runs, by title: for a slope the feed has a status for only as one (a cross track). */
  runPois?: RegExp;
}

export const NON_SKI = /toboggan|rodel|sledding|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun park|snow ?park/i;

const TITLE_NUMBER = /^(\d{1,3}[a-z]?)(?:\s+|$)/i;

export const titleNumber: ReadNumber = (title) => TITLE_NUMBER.exec(title)?.[1];

/** The item's own number field, '' when it has none. */
export const fieldNumber = (it: IntermapsItem): string => (it.popup?.number ?? it.number ?? '').trim();

export const rawStatus = (it: IntermapsItem): string | undefined => it.status ?? it.popup?.status ?? undefined;

export const isNonSki = (it: IntermapsItem, nonSki: RegExp): boolean => nonSki.test(it.popup?.subtitle ?? it.subtitle ?? '');

export const collapseSpaces = (s: string): string => s.replace(/\s+/g, ' ');

export function mapStatus(raw: string | undefined): ItemStatus {
  const s = (raw ?? '').trim().toLowerCase();
  if (s === 'open') return 'open';
  if (/clos|prep|out_of/.test(s)) return 'closed';
  return 'unknown';
}

/** The feed under raw[key]; throws (prefixed with resortId) when it isn't one. */
export function readFeed(raw: RawResponses, key: string, resortId: string): IntermapsFeed {
  const body = raw[key];
  if (!body) throw new Error(`${resortId}: missing "${key}" response`);
  let data: Partial<IntermapsFeed> | null;
  try {
    data = JSON.parse(body) as Partial<IntermapsFeed> | null;
  } catch (e) {
    throw new Error(`${resortId}: ${key} response is not JSON (${(e as Error).message})`);
  }
  if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
    throw new Error(`${resortId}: ${key} JSON has no "lifts"/"slopes" arrays; feed format changed?`);
  }
  return data as IntermapsFeed;
}

/** Runs, then lifts, each read by parseItem (undefined drops the item); throws when either list ends up empty. */
export function collectItems(
  feed: IntermapsFeed,
  resortId: string,
  parseItem: (it: IntermapsItem, kind: ItemKind) => SourceItem | undefined,
): SourceItem[] {
  const read = (list: IntermapsItem[], kind: ItemKind) => list.map((it) => parseItem(it, kind)).filter((x): x is SourceItem => !!x);
  const lifts = read(feed.lifts, 'lift');
  const runs = read(feed.slopes, 'run');
  if (lifts.length === 0 || runs.length === 0) {
    throw new Error(`${resortId}: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
  }
  return [...runs, ...lifts];
}

const RANK: Record<ItemStatus, number> = { open: 2, closed: 1, unknown: 0 };

function mergeSegments(items: SourceItem[]): SourceItem[] {
  const byTitle = new Map<string, SourceItem>();
  for (const it of items) {
    const key = `${it.kind}:${it.source_name}`;
    const prev = byTitle.get(key);
    if (!prev || RANK[it.status] > RANK[prev.status]) byTitle.set(key, it);
  }
  return [...byTitle.values()];
}

/** The run numbers that more than one of these items has. */
function repeatedNumbers(items: SourceItem[]): Set<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { kind, source_id } of items) {
    if (kind !== 'run' || !source_id) continue;
    if (seen.has(source_id)) repeated.add(source_id);
    seen.add(source_id);
  }
  return repeated;
}

export function parseFeed(feed: IntermapsFeed, resortId: string, options: IntermapsOptions = {}): SourceItem[] {
  const { runNumber = titleNumber, liftNumber, nonSki = NON_SKI, skip, cleanTitle = (t) => t, sector: sectorOf } = options;
  const feedIds = new Map<SourceItem, string>();
  const pois = options.runPois ? Object.values(feed.pois ?? {}).flat().filter((it) => options.runPois!.test(it.popup?.title ?? '')) : [];
  const items = collectItems({ ...feed, slopes: [...feed.slopes, ...pois] }, resortId, (it, kind) => {
    const title = cleanTitle(collapseSpaces(it.popup?.title ?? '')).trim();
    if (!title || isNonSki(it, nonSki)) return undefined;
    const raw = rawStatus(it);
    const status = mapStatus(raw);
    if (skip?.(title, kind, status, it)) return undefined;
    const number = kind === 'run' ? runNumber(title, it) : liftNumber?.(title, it);
    const sector = sectorOf?.(kind, number, title);
    const item: SourceItem = {
      kind,
      source_name: title,
      ...(number ? { source_id: number } : {}),
      status,
      raw_status: raw,
      ...(sector ? { sector } : {}),
    };
    if (it.id) feedIds.set(item, it.id);
    return item;
  });
  if (options.splitRepeats) {
    const repeated = repeatedNumbers(items);
    for (const item of items) {
      if (item.kind === 'run' && item.source_id && repeated.has(item.source_id)) item.source_id += ` ${feedIds.get(item) ?? '?'}`;
    }
  }
  return options.mergeSegments ? mergeSegments(items) : items;
}

/**
 * The adapter for a resort whose `intermaps` source is its Intermaps feed; most need no options. With `liftHours`,
 * the lifts also get the hours it reads as [lift name, hours] from the optional `hours` source, matched by name.
 */
export function intermapsAdapter(options: IntermapsOptions & { liftHours?: (html: string) => [string, Hours][] } = {}): StatusAdapter {
  return {
    parse(raw, config) {
      const items = parseFeed(readFeed(raw, 'intermaps', config.id), config.id, options);
      if (raw.hours && options.liftHours) {
        const lookup = hoursLookup(options.liftHours(raw.hours));
        for (const it of items) {
          const hours = it.kind === 'lift' ? lookup(it.source_name) : undefined;
          if (hours) it.hours = hours;
        }
      }
      return items;
    },
    sourceChangedAt: (raw, config) => readFeed(raw, 'intermaps', config.id).lastUpdate,
  };
}
