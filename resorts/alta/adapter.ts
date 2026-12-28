// Alta: https://www.alta.com/lift-terrain-status, whose first script is `window.Alta = {...}` with
//   liftStatus.lifts: [{ name, open, opening_at, closing_at, updated_at, runs: [{ name, slug, open, updated_at }] }]
// The runs are listed under the lifts that reach them, so some are there twice, with the same slug and state.
// `open` is the only state; a lift on hold isn't told apart. "Groomed" runs are open too.
import type { RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { jsonAfter } from '../_shared/next-flight.ts';

interface Entry {
  name: string;
  slug: string;
  open?: boolean;
  /** "2026-12-28 09:15:12", local time. */
  updated_at?: string;
}
interface Lift extends Entry {
  opening_at?: string;
  closing_at?: string;
  runs: Entry[];
}

const stateOf = (e: Entry) =>
  ({ status: e.open === true ? 'open' : e.open === false ? 'closed' : 'unknown', raw_status: String(e.open) }) satisfies Partial<SourceItem>;

function readLifts(raw: RawResponses, config: ResortConfig): Lift[] {
  if (!raw.official) throw new Error(`${config.id}: missing "official" response`);
  const lifts = jsonAfter<{ liftStatus?: { lifts?: Lift[] } }>(raw.official, 'window.Alta = ')?.liftStatus?.lifts ?? [];
  if (!lifts.some((l) => l.runs?.length)) throw new Error(`${config.id}: no lifts with runs on the page`);
  return lifts;
}

const adapter: StatusAdapter = {
  parse(raw, config) {
    const lifts = readLifts(raw, config);
    const runs = new Map<string, SourceItem>();
    for (const lift of lifts) {
      for (const run of lift.runs) {
        const seen = runs.get(run.slug);
        if (!seen) runs.set(run.slug, { kind: 'run', source_name: run.name.trim(), ...stateOf(run), sector: lift.name });
        // Reached by either lift, so open when one of them says so.
        else if (run.open) Object.assign(seen, stateOf(run));
      }
    }
    return [
      ...runs.values(),
      ...lifts.map((l): SourceItem => {
        const hours = parseTimeRange(`${l.opening_at} - ${l.closing_at}`);
        return { kind: 'lift', source_name: l.name.trim(), ...stateOf(l), ...(hours && { hours }) };
      }),
    ];
  },

  /** The newest edit to any of the lifts and runs. */
  sourceChangedAt(raw, config) {
    const times = readLifts(raw, config).flatMap((l) => [l, ...l.runs]).flatMap((e) => e.updated_at ?? []);
    return times.sort().at(-1)?.replace(' ', 'T');
  },
};

export default adapter;
