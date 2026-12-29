import { clean, withStates, type State } from '../_shared/japanese-pages.ts';
import type { ItemKind, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the JSON behind https://snolio.ski/en/resorts/jp-muikamachi-hakkaisan/. SNOLIO reads the resort's own page a few
// times a day; `fetched_at` is when. `units` (courses) and `lifts` have the states at that moment, all closed outside
// operating hours; `day_status` has those of the day it's for.

const STATES: Record<string, State> = {
  open: { status: 'open' },
  partial: { status: 'open', basis: 'partly open' },
  closed: { status: 'closed' },
};
/** The feed has the lifts by their letter on the piste map only. */
const LIFTS: Record<string, string> = {
  A: '八海山ロープウェー',
  B: '八海山第1ロマンスリフト',
  C: '八海山第2ロマンスリフト',
  D: '八海山第3ロマンスリフト',
};

interface Item {
  id: string;
  /** Courses only: "A3 ダウンヒルコース". */
  label?: string;
  state: string;
  /** "fact" when it's from the resort's page; SNOLIO estimates others. */
  basis: string;
  /** "after_hours" when it's only closed because the day is over or hasn't begun. */
  why?: string;
  hours?: { from: string; to: string };
}
interface Lists {
  units: Item[];
  lifts: Item[];
}
interface Feed extends Lists {
  fetched_at: string;
  day_status?: Lists & { date: string; basis: string };
  /** The whole resort is closed, until that day or until further notice. */
  closure?: { until?: string | null } | null;
}

function feed(raw: RawResponses): Feed {
  if (!raw.official) throw new Error('hakkaisan: missing "official" response');
  return JSON.parse(raw.official) as Feed;
}

function readAt(f: Feed): Date {
  const time = new Date(f.fetched_at);
  if (Number.isNaN(time.getTime())) throw new Error(`hakkaisan: unexpected fetched_at "${f.fetched_at}"`);
  return time;
}

const adapter: StatusAdapter = {
  updatedAt: (raw) => readAt(feed(raw)),

  parse(raw, config) {
    const f = feed(raw);
    const day = readAt(f).toLocaleDateString('sv-SE', { timeZone: config.timezone });
    const shut = !!f.closure && (!f.closure.until || f.closure.until >= day);
    const ofDay = !shut && f.day_status?.date === day && f.day_status.basis === 'observed' ? f.day_status : undefined;

    const read = (kind: ItemKind, now: Item[], today: Item[] = []) =>
      now.map((item): SourceItem => {
        const { state, basis } = (item.why === 'after_hours' && today.find((i) => i.id === item.id)) || item;
        const code = item.id.replace(/^HAKKAISAN-/, '');
        const [, number, name] = /^([A-Z]\d+) (.+)$/.exec(clean(item.label)) ?? [];
        return {
          kind,
          source_id: number ?? code,
          source_name: name ?? LIFTS[code] ?? code,
          ...((basis === 'fact' && STATES[state]) || { status: 'unknown' }),
          raw_status: state,
          ...(item.hours ? { hours: { opens: item.hours.from, closes: item.hours.to } } : {}),
        };
      });
    return [
      ...withStates(read('run', f.units, ofDay?.units), 'hakkaisan: courses'),
      ...withStates(read('lift', f.lifts, ofDay?.lifts), 'hakkaisan: lifts'),
    ];
  },
};

export default adapter;
