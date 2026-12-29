import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';
import type { Hours, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the JSON behind https://furapuri.com/ski/. That page's script and stylesheet say what the numbers mean. Courses
// are the parts drawn on its map and have no names.

const COURSE_STATES: Record<number, State> = {
  0: { status: 'open' },
  1: { status: 'open' }, // ungroomed
  2: { status: 'open', basis: 'night skiing' },
  3: { status: 'closed' },
};
const LIFT_STATES: Record<number, State> = {
  0: { status: 'open' },
  1: { status: 'closed' },
  2: { status: 'closed', basis: 'high wind' },
  3: { status: 'closed', basis: 'mechanical failure' },
  4: { status: 'closed', basis: 'maintenance' },
};
const ZONES: Record<string, string> = { 富良野: 'Furano Zone', 北の峰: 'Kitanomine Zone' };

interface Feed {
  courses: { id: string; status: number }[];
  lgrs: { id: string; name: string; name_en: string; zone: string; status: number; operating_hours: string }[];
  info: { data: string };
}

function feed(raw: RawResponses): Feed {
  if (!raw.official) throw new Error('furano: missing "official" response');
  return JSON.parse(raw.official) as Feed;
}

/** The note for skiers starts with its day: "2026年12月28日(月)<br />Monday, December 28, 2026". */
function dayOf(f: Feed): string {
  const m = /^(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(clean(f.info?.data));
  if (!m) throw new Error('furano: no date in the feed');
  return [m[1], m[2].padStart(2, '0'), m[3].padStart(2, '0')].join('-');
}

/** "8:30-15:20", or with a break "9:00-12:00<br />13:00-15:30". */
function liftHours(text: string): Hours | undefined {
  const ranges = (text ?? '').split(/<br\s*\/?>/).flatMap((part) => hoursOf(part) ?? []);
  if (!ranges.length) return undefined;
  const [first, last] = [ranges[0], ranges[ranges.length - 1]];
  return { opens: first.opens, closes: last.closes, ...(ranges.length > 1 ? { note: `closed ${first.closes}–${last.opens}` } : {}) };
}

const adapter: StatusAdapter = {
  // The resort's server gives the time the file was written, not when it was asked for.
  sourceChangedAt(_raw, _config, lastModified) {
    const time = Date.parse(lastModified?.official ?? '');
    return Number.isNaN(time) ? undefined : new Date(time).toISOString();
  },

  parse(raw, _config, _failed, today) {
    const f = feed(raw);
    const lifts = f.lgrs.map((l): SourceItem => {
      const hours = liftHours(l.operating_hours);
      const zone = clean(l.zone);
      return {
        kind: 'lift',
        source_id: l.id,
        source_name: clean(l.name_en) || clean(l.name),
        ...(LIFT_STATES[l.status] ?? { status: 'unknown' }),
        raw_status: String(l.status),
        ...(zone ? { sector: ZONES[zone] ?? zone } : {}),
        ...(hours ? { hours } : {}),
      };
    });
    const runs = f.courses.map(
      (c): SourceItem => ({
        kind: 'run',
        source_id: c.id,
        source_name: c.id,
        ...(COURSE_STATES[c.status] ?? { status: 'unknown' }),
        raw_status: String(c.status),
      }),
    );
    return onlyFromToday([...withStates(lifts, 'furano: lifts'), ...withStates(runs, 'furano: courses')], dayOf(f), today);
  },
};

export default adapter;
