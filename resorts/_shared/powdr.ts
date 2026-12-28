// The lift and trail report of the Powdr resorts (Mt. Bachelor, Snowbird, Copper Mountain, SilverStar), whose sites share a build.
// The official report page fills itself from https://api.<site>/api/v1/dor/lift-trail-report:
//   { lift: [{ name, sector: { name }, type, hours, season, status, updated }],
//     trail: [{ name, sector: { name }, type, season, status, updated }] }
// It's the year-round list, so it also has the summer lifts and the bike, hiking, nordic, snowshoe and uphill trails.
import type { HoursPeriod, ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

interface Entry {
  name: string;
  sector?: { name?: string };
  type: string;
  season: string;
  status: string;
  hours?: string;
  /** When this item was last edited, in Unix seconds. */
  updated: number;
}

// The states of the page's own script; it shows them as Open, Open & Groomed, Closed, On Hold and Expected.
const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  opening: { status: 'open' },
  opened_and_groomed: { status: 'open' },
  closed: { status: 'closed' },
  close: { status: 'closed' },
  on_hold: { status: 'closed', basis: 'on hold' },
  'on-hold': { status: 'closed', basis: 'on hold' },
  // What the lifts say in the morning, until the resort reports them open.
  expected: { status: 'unknown', basis: 'expected, but not reported open yet' },
};

const RUN_TYPES = ['alpine_trail', 'terrain_park_trail'];

/** "9:00 a.m. - 4:00 p.m.", "9 am - 3:45 pm", "9a-2:30P" or "9:00am - 4:00pm daily". */
export function hoursOf(s = ''): { opens: string; closes: string } | undefined {
  const time = String.raw`(\d{1,2})(?::(\d{2}))?\s*([ap])(?:\.?m\b\.?)?`;
  const m = new RegExp(String.raw`^\s*${time}\s*[-–]\s*${time}(?:\s*daily)?\s*$`, 'i').exec(s);
  if (!m) return undefined;
  const time24 = (h: string, min = '00', half: string) =>
    `${String((Number(h) % 12) + (half.toLowerCase() === 'p' ? 12 : 0)).padStart(2, '0')}:${min}`;
  const [opens, closes] = [time24(m[1], m[2], m[3]), time24(m[4], m[5], m[6])];
  return opens < closes ? { opens, closes } : undefined;
}

/** The adapter for a resort whose lift-trail-report is the `official` source. */
export function powdrAdapter() {
  function read(raw: RawResponses, config: ResortConfig) {
    if (!raw.official) throw new Error(`${config.id}: missing "official" response`);
    const report = JSON.parse(raw.official) as { lift?: Entry[]; trail?: Entry[] };
    // A park can be marked as summer and be open in winter, so only lifts go by season.
    const lifts = (report.lift ?? []).filter((l) => l.season !== 'summer');
    const runs = (report.trail ?? []).filter((t) => RUN_TYPES.includes(t.type));
    if (!lifts.length || !runs.length) throw new Error(`${config.id}: ${lifts.length} lifts and ${runs.length} runs in the report`);
    return { lifts, runs };
  }

  const item = (kind: SourceItem['kind'], e: Entry): SourceItem => {
    const hours = hoursOf(e.hours);
    const sector = e.sector?.name?.trim();
    return {
      kind,
      source_name: e.name.trim(),
      ...(STATES[e.status] ?? { status: 'unknown' }),
      raw_status: e.status,
      ...(sector ? { sector } : {}),
      ...(hours ? { hours } : {}),
    };
  };

  return {
    parse(raw, config) {
      const { lifts, runs } = read(raw, config);
      return [...runs.map((r) => item('run', r)), ...lifts.map((l) => item('lift', l))];
    },

    /** For the runs: from the first lift's opening to the last one's closing, without the carpets (one is for tubing). */
    hours(raw, config): HoursPeriod[] {
      const hours = read(raw, config)
        .lifts.filter((l) => l.type !== 'carpet')
        .map((l) => item('lift', l))
        .flatMap((l) => (l.status !== 'closed' && l.hours) || []);
      if (!hours.length) return [];
      return [{ opens: hours.map((h) => h.opens).sort()[0], closes: hours.map((h) => h.closes).sort().at(-1)! }];
    },

    /** The report has no date of its own; this is the newest edit to any of its lifts and runs. */
    sourceChangedAt(raw, config) {
      const { lifts, runs } = read(raw, config);
      const newest = Math.max(...[...lifts, ...runs].map((e) => e.updated).filter(Number.isFinite));
      return Number.isFinite(newest) ? new Date(newest * 1000).toISOString() : undefined;
    },
  } satisfies StatusAdapter;
}
