// What a resort has and how much of it is open: run length and count by difficulty, lifts by type. Counted from the
// runs and lifts drawn on the map, not from the resort's own totals, so the numbers agree with what the map shows.
import { distanceM, lines } from '../../scripts/lib/geo.ts';
import { difficultyName, EASIEST_FIRST } from './difficulty.ts';
import { difficultyColours, RUN_COLOURS, SKI_USES } from './mapstyle.ts';
import { featureStatus, itemsForFeature, type ItemStatus, type ResortStatus, type SkiCollection, type SkiFeature } from './status-core.ts';

/** A number per status. Unknown is never part of open or closed. */
export type Split = Record<ItemStatus, number>;

export interface MetricRow {
  name: string;
  /** The run colour on the map; none for totals and lifts. */
  colour?: string;
  count: Split;
  /** Zero for lifts. */
  km: Split;
}

export interface Metrics {
  runs: { total: MetricRow; rows: MetricRow[] };
  lifts: { total: MetricRow; rows: MetricRow[] };
}

const NO_DIFFICULTY = 'No difficulty given';
const DIFFICULTY_ORDER = [...EASIEST_FIRST, 'freeride', 'extreme'];

const LIFT_NAMES: Record<string, string> = {
  cable_car: 'Cable cars',
  gondola: 'Gondolas',
  mixed_lift: 'Mixed lifts',
  chair_lift: 'Chairlifts',
  funicular: 'Funiculars',
  railway: 'Railways',
  't-bar': 'T-bars',
  'j-bar': 'J-bars',
  platter: 'Platter lifts',
  drag_lift: 'Drag lifts',
  rope_tow: 'Rope tows',
  magic_carpet: 'Magic carpets',
};

/** Position in a list, with anything that isn't in it last. */
const rank = (list: string[], x: string) => (list.includes(x) ? list.indexOf(x) : list.length);

const row = (name: string, colour?: string): MetricRow => ({
  name,
  colour,
  count: { open: 0, closed: 0, unknown: 0 },
  km: { open: 0, closed: 0, unknown: 0 },
});

export const sum = (s: Split): number => s.open + s.closed + s.unknown;

const osmKey = (f: SkiFeature) => (f.properties.osm ?? []).join(',');

interface Piece {
  f: SkiFeature;
  st: ItemStatus;
  km: number;
}

/**
 * Joins the pieces OpenStreetMap splits one run or lift into. Pieces belong together when they have the same name, or
 * when one has no name but the resort lists it as the same run. Pieces that nothing names come back separately.
 */
function group(pieces: Piece[], status: ResortStatus | undefined, kind: (f: SkiFeature) => string): { groups: Piece[][]; unnamed: Piece[] } {
  const groups = new Map<unknown, Piece[]>();
  const byItem = new Map<unknown, Piece[]>();
  const add = (key: unknown, p: Piece) => {
    const g = groups.get(key) ?? [];
    g.push(p);
    groups.set(key, g);
    return g;
  };
  const items = (p: Piece) => itemsForFeature(p.f.properties.osm ?? [], status);
  for (const p of pieces) {
    const { label } = p.f.properties;
    if (!label) continue;
    const g = add(`${kind(p.f)}|${label}`, p);
    for (const it of items(p)) byItem.set(it, g);
  }
  const unnamed: Piece[] = [];
  for (const p of pieces) {
    if (p.f.properties.label) continue;
    const listed = items(p);
    const named = listed.map((it) => byItem.get(it)).find((g) => g);
    if (named) named.push(p);
    else if (listed.length) add(listed[0], p);
    else unnamed.push(p);
  }
  return { groups: [...groups.values()], unnamed };
}

const mostOpen = (g: Piece[]): ItemStatus => (g.some((p) => p.st === 'open') ? 'open' : g.some((p) => p.st === 'closed') ? 'closed' : 'unknown');

/**
 * A resort's metrics from its loaded map data (runs that went through withConvention, runs and lifts with a `label`).
 * Counts what is in its ski area or on its own list: resorts list runs that OpenStreetMap leaves out of the area, and
 * the rest of the extract is neighbours'. `drawn` is what's on the map, where a neighbour that shares a run may know
 * its status when this resort doesn't.
 */
export function resortMetrics(data: { runs: SkiCollection; lifts: SkiCollection }, status: ResortStatus | undefined, drawn: SkiFeature[] = []): Metrics {
  const drawnStatus = new Map(drawn.map((f) => [osmKey(f), f.properties.st as ItemStatus]));
  const pieces = (fc: SkiCollection): Piece[] =>
    fc.features
      .filter((f) => f.properties.in_resort || itemsForFeature(f.properties.osm ?? [], status).length)
      .map((f) => ({
        f,
        st: drawnStatus.get(osmKey(f)) ?? featureStatus(f.properties.osm ?? [], status),
        km: lines(f.geometry).reduce((km, l) => km + l.slice(1).reduce((n, p, i) => n + distanceM(l[i], p) / 1000, 0), 0),
      }));

  const runTotal = row('All runs');
  const runRows = new Map<string, MetricRow & { order: number }>();
  const runRow = (f: SkiFeature) => {
    const { difficulty = '', conv = 'europe' } = f.properties;
    const order = rank(DIFFICULTY_ORDER, difficulty);
    const name = DIFFICULTY_ORDER.includes(difficulty) ? difficultyName(difficulty, conv).replace(/ run$/, '') : NO_DIFFICULTY;
    const r = runRows.get(name) ?? { ...row(name, difficultyColours(conv)[difficulty] ?? RUN_COLOURS.grey), order };
    runRows.set(name, r);
    return r;
  };
  // Areas mostly outline a run that's also there as a line, so only lines count (as in OpenSkiMap's statistics).
  const runs = pieces(data.runs).filter((p) => p.f.properties.uses?.some((u) => SKI_USES.includes(u)) && p.km > 0);
  for (const { f, st, km } of runs) {
    runRow(f).km[st] += km;
    runTotal.km[st] += km;
  }
  for (const g of group(runs, status, () => '').groups) {
    // Pieces of one run can differ in difficulty: it counts under the one most of it has.
    const lengths = new Map<MetricRow, number>();
    for (const p of g) lengths.set(runRow(p.f), (lengths.get(runRow(p.f)) ?? 0) + p.km);
    const [main] = [...lengths].reduce((a, b) => (b[1] > a[1] ? b : a));
    const st = mostOpen(g);
    main.count[st]++;
    runTotal.count[st]++;
  }

  const liftTotal = row('All lifts');
  const liftRows = new Map<string, MetricRow>();
  const liftType = (f: SkiFeature) => f.properties.liftType ?? 'lift';
  const lifts = group(pieces(data.lifts), status, liftType);
  for (const g of [...lifts.groups, ...lifts.unnamed.map((p) => [p])]) {
    const name = LIFT_NAMES[liftType(g[0].f)] ?? 'Other lifts';
    const r = liftRows.get(name) ?? row(name);
    liftRows.set(name, r);
    const st = mostOpen(g);
    r.count[st]++;
    liftTotal.count[st]++;
  }
  const liftOrder = (r: MetricRow) => rank(Object.values(LIFT_NAMES), r.name);

  return {
    runs: { total: runTotal, rows: [...runRows.values()].sort((a, b) => a.order - b.order).map(({ order: _, ...r }) => r) },
    lifts: { total: liftTotal, rows: [...liftRows.values()].sort((a, b) => liftOrder(a) - liftOrder(b)) },
  };
}
