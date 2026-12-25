// Two JSON feeds per mountain, as the official lift status and grooming report pages load them:
//   lifts: { liftStatuses: [{ liftName, status, area, type, hoursOfOperation }] }, status Open, Closed or On Hold
//   runs:  { areas: [{ name, trails: [{ name, difficulty, isOpen, isDayOpen }] }] }
// The pages draw their "Open" column from isDayOpen. They never show isOpen, which appears to mean open for the season.
import type { HoursPeriod, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange, widest } from '../../scripts/lib/hours.ts';

interface Lift {
  liftName: string;
  status?: string;
  area: string;
  /** Seats per chair or cabin; "1" is a carpet or platter. */
  type?: string;
  hoursOfOperation?: string;
}
interface Trail {
  name: string;
  difficulty: string;
  isDayOpen?: unknown;
}

const MOUNTAINS = [
  { key: 'snowmass', name: 'Snowmass' },
  { key: 'aspen-mountain', name: 'Aspen Mountain' },
  { key: 'aspen-highlands', name: 'Aspen Highlands' },
  { key: 'buttermilk', name: 'Buttermilk' },
];

/** Routes for skinning up: "open" there means you may walk up, not that a run is open. */
const UPHILL = 'Uphill Routes';
/** Links Snowmass Base Village and the Mall until late in the evening, so it says nothing about when the runs close. */
const VILLAGE_LIFT = 'Sky Cab Gondola';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readJson(raw: RawResponses, key: string): any {
  if (!raw[key]) throw new Error(`aspen: missing "${key}" response`);
  try {
    return JSON.parse(raw[key]);
  } catch {
    throw new Error(`aspen: "${key}" is not JSON`);
  }
}

function readLifts(raw: RawResponses, mountain: string): Lift[] {
  const lifts = readJson(raw, `${mountain}-lifts`)?.liftStatuses as Lift[] | undefined;
  if (!lifts?.length) throw new Error(`aspen: no lifts in "${mountain}-lifts"`);
  return lifts;
}

function readTrails(raw: RawResponses, mountain: string): (Trail & { area: string })[] {
  const areas = readJson(raw, `${mountain}-runs`)?.areas as { name: string; trails?: Trail[] }[] | undefined;
  const trails = (areas ?? []).filter((a) => a.name !== UPHILL).flatMap((a) => (a.trails ?? []).map((t) => ({ ...t, area: a.name })));
  if (!trails.length) throw new Error(`aspen: no runs in "${mountain}-runs"`);
  return trails;
}

function liftStatus(status: string | undefined): { status: ItemStatus; basis?: string } {
  switch (status?.toLowerCase()) {
    case 'open':
      return { status: 'open' };
    case 'closed':
      return { status: 'closed' };
    case 'on hold':
      return { status: 'closed', basis: 'on hold' };
    default:
      return { status: 'unknown' };
  }
}

export default {
  parse(raw) {
    const lifts = MOUNTAINS.flatMap((m) =>
      readLifts(raw, m.key).map((l): SourceItem => {
        const hours = parseTimeRange(l.hoursOfOperation);
        return {
          kind: 'lift',
          source_name: clean(l.liftName),
          ...liftStatus(l.status),
          raw_status: l.status,
          sector: `${m.name} · ${clean(l.area)}`,
          ...(hours ? { hours } : {}),
        };
      }),
    );
    const trails = MOUNTAINS.flatMap((m) => readTrails(raw, m.key).map((t) => ({ ...t, name: clean(t.name), mountain: m.name })));
    const runs = trails.map((t): SourceItem => {
      // Some names are used on two mountains (Buckskin), some twice on one (Jim's, an easier and a harder run).
      const same = trails.filter((o) => o.name.toLowerCase() === t.name.toLowerCase());
      const suffix = same.length < 2 ? '' : same.some((o) => o !== t && o.mountain === t.mountain) ? ` (${t.difficulty})` : ` (${t.mountain})`;
      return {
        kind: 'run',
        source_name: t.name + suffix,
        status: t.isDayOpen === true ? 'open' : t.isDayOpen === false ? 'closed' : 'unknown',
        raw_status: `isDayOpen: ${t.isDayOpen}`,
        sector: `${t.mountain} · ${clean(t.area)}`,
      };
    });
    return [...runs, ...lifts];
  },

  /** For the runs: the running lifts on the mountains, without the carpets and the village gondola. */
  hours(raw): HoursPeriod[] {
    const lifts = MOUNTAINS.flatMap((m) => readLifts(raw, m.key));
    const hours = widest(lifts.filter((l) => l.status !== 'Closed' && l.type !== '1' && l.liftName !== VILLAGE_LIFT).map((l) => parseTimeRange(l.hoursOfOperation)));
    return hours ? [hours] : [];
  },
} satisfies StatusAdapter;
