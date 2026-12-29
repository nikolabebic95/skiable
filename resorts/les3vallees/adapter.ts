import { widest } from '../../scripts/lib/hours.ts';
import type { Hours, ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the feed (itinemap) behind the interactive map on les3vallees.com, one response for runs and one for lifts, for
// all valleys. Apart from those in MIXED_UP, its states are the same as on the official list, https://www.les3vallees.com/fr/live/ouverture-des-pistes-et-remontees.
//
// - A run is often several pieces with one name, and the valleys reuse each other's names (Ours, Coqs, Olympic) without the
//   feed saying which valley an item is in. Pieces with the same name and difficulty less than 2 km apart are one run here.
// - An item's id is "track-<lowest feed id of its pieces>" or "lift-<feed id>", so it never matches a piste number, and
//   matching.yaml has one key per item.
// - The feed also has walks, sledge runs, snow parks, ski school gardens and helper lines for the drawing; they're left out.
//
// The fixture is a cut-down copy: only the fields below, without texts, images or the drawn lines.

interface FeedItem {
  id: number;
  name: string;
  opened: boolean;
  /** Planned to open, but not open yet ("Prévision" on the official list, which counts it as open). */
  openedScheduled?: boolean;
  onFieldMessage?: string | null;
  openingHour?: string | null;
  closingHour?: string | null;
  characteristics?: number[];
  /** Difficulty of a run: 70 green, 71 blue, 72 red, 73 black. Absent for anything that isn't a graded run. */
  level?: number | null;
  start: { coordinates: number[] };
  end: { coordinates: number[] };
}

const LEVELS = new Set([70, 71, 72, 73]);
const LUGE = 38;
const NOT_PUBLIC = 44;
const ZIPLINE = 70;

/** Race and practice runs that the official list has among the ski runs, though the feed gives them no difficulty. */
const UNGRADED_RUNS = new Set([1253, 1259, 1261, 1262, 1264, 1265, 1266, 1267, 1302, 1305, 1318]);
/** Lines that only help draw the map, for runs that are in the feed as well: their positions are placeholders. */
const DRAWING_ONLY = new Set([1334, 1348, 1349, 1352, 1354, 1357]);
/** 469 is a second Plan des Mains at a placeholder position, 470 the hidden stretch of another lift, 471 a pedestrian access. */
const NOT_LIFTS = new Set([469, 470, 471]);

/**
 * The feed gives these the state, note and hours of something of the same name in another valley: Blanchot and Eterlou in Val
 * Thorens, Bosses in Courchevel, Crêtes in Méribel, and Méribel's lift Doron (398). On 2026-12-28 it had Eterlou closed for a race in Méribel while the
 * official list had it open. Their own state isn't in the feed.
 */
const MIXED_UP = new Set([398, 789, 797, 884, 921]);

/** Village transport that runs before and after the skiing, some of it until 23:30: Olympe (from Brides), Preyerand, Chalets, Jardin Alpin, Praz, Grangettes. */
const VILLAGE_LIFTS = new Set([323, 324, 354, 395, 400, 433, 434, 473]);

const SAME_RUN_KM = 2;

function readFeed(raw: RawResponses, key: string): FeedItem[] {
  let data: unknown;
  try {
    data = JSON.parse(raw[key] ?? '');
  } catch {
    throw new Error(`les3vallees: ${key} isn't JSON`);
  }
  if (!Array.isArray(data) || !data.length) throw new Error(`les3vallees: no items in ${key}`);
  for (const it of data as FeedItem[]) {
    if (typeof it?.id !== 'number' || typeof it.name !== 'string' || typeof it.opened !== 'boolean' || !it.start?.coordinates || !it.end?.coordinates) {
      throw new Error(`les3vallees: unexpected item in ${key}: ${JSON.stringify(it)?.slice(0, 120)}`);
    }
  }
  return data as FeedItem[];
}

const isRun = (t: FeedItem) =>
  (LEVELS.has(t.level ?? 0) || UNGRADED_RUNS.has(t.id)) &&
  !/portion cach/i.test(t.name) &&
  !DRAWING_ONLY.has(t.id) &&
  !t.characteristics?.some((c) => c === LUGE || c === NOT_PUBLIC);

const isLift = (l: FeedItem) => l.name.trim() !== 'PAS DE NOM' && !NOT_LIFTS.has(l.id) && !l.characteristics?.includes(ZIPLINE);

/** The notes on open items that mean it can't be skied, or not all of it. Others (snow, wind) don't change the state. */
function limitation(note: string): string | undefined {
  if (/partie basse ferm|haut de piste|partie haute/i.test(note)) return 'only the upper part is open';
  if (/partie haute ferm|bas de piste|partie basse/i.test(note)) return 'only the lower part is open';
  if (/partiel/i.test(note)) return 'only partly open';
  if (/comp[ée]tition/i.test(note)) return 'reserved for a competition';
  return undefined;
}

type Reading = { status: ItemStatus; basis?: string };

function read(it: FeedItem): Reading {
  if (MIXED_UP.has(it.id)) return { status: 'unknown', basis: 'the source mixes it up with the same name in another valley' };
  if (it.openedScheduled) return { status: 'closed', basis: 'planned to open' };
  if (!it.opened) return { status: 'closed' };
  const basis = limitation(it.onFieldMessage ?? '');
  return basis ? { status: 'unknown', basis } : { status: 'open' };
}

function combine(readings: Reading[]): Reading {
  const [first] = readings;
  if (readings.every((r) => r.status === first.status)) return first;
  return { status: 'unknown', basis: 'only partly open' };
}

function hoursOf(pieces: FeedItem[]): Hours | undefined {
  if (pieces.some((p) => MIXED_UP.has(p.id))) return undefined;
  const time = (t?: string | null) => /^([01]\d|2[0-3]):[0-5]\d(?=:\d\d$)/.exec(t ?? '')?.[0];
  const all = pieces.map((p) => ({ opens: time(p.openingHour), closes: time(p.closingHour) }));
  const { opens, closes } = all[0];
  if (!opens || !closes || opens >= closes || all.some((h) => h.opens !== opens || h.closes !== closes)) return undefined;
  return { opens, closes };
}

function toItem(kind: ItemKind, prefix: string, pieces: FeedItem[]): SourceItem {
  const [first] = pieces;
  const raw_status = [...new Set(pieces.map((p) => [p.openedScheduled ? 'planned' : p.opened ? 'open' : 'closed', p.onFieldMessage?.trim()].filter(Boolean).join(': ')))].join('; ');
  const { status, basis } = combine(pieces.map(read));
  const hours = hoursOf(pieces);
  return { kind, source_name: first.name.trim(), source_id: `${prefix}-${first.id}`, status, raw_status, ...(basis && { basis }), ...(hours && { hours }) };
}

const nameKey = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function km([lonA, latA]: number[], [lonB, latB]: number[]): number {
  return Math.hypot((lonA - lonB) * 111.3 * Math.cos((latA * Math.PI) / 180), (latA - latB) * 111.2);
}

const near = (a: FeedItem, b: FeedItem) =>
  [a.start, a.end].some((p) => [b.start, b.end].some((q) => km(p.coordinates, q.coordinates) < SAME_RUN_KM));

/** Joins the pieces of each run; see the top of the file. */
function groupPieces(tracks: FeedItem[]): FeedItem[][] {
  const byName = new Map<string, FeedItem[][]>();
  for (const t of tracks) {
    const key = `${nameKey(t.name)}|${t.level ?? ''}`;
    const groups = byName.get(key) ?? [];
    const touching = groups.filter((g) => g.some((p) => near(p, t)));
    byName.set(key, [...groups.filter((g) => !touching.includes(g)), [t, ...touching.flat()]]);
  }
  return [...byName.values()].flat().map((g) => g.sort((a, b) => a.id - b.id));
}

const adapter: StatusAdapter = {
  parse(raw) {
    const runs = groupPieces(readFeed(raw, 'tracks').filter(isRun)).map((g) => toItem('run', 'track', g));
    const lifts = readFeed(raw, 'lifts').filter(isLift).map((l) => toItem('lift', 'lift', [l]));
    if (!runs.length || !lifts.length) throw new Error('les3vallees: no runs or lifts left after filtering');
    return [...runs, ...lifts];
  },
  hours(raw) {
    const skiing = widest(readFeed(raw, 'lifts').filter((l) => isLift(l) && !VILLAGE_LIFTS.has(l.id)).map((l) => hoursOf([l])));
    return skiing ? [skiing] : [];
  },
};

export default adapter;
