import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: the JSON behind https://yamaboku.co.jp/, which staff fill in each morning. When it isn't from today, the site
// itself guesses the lifts from their opening hours; here they're unknown.

const LIFT_STATES: Record<string, State> = {
  running: { status: 'open' },
  suspended: { status: 'closed' },
  closed: { status: 'closed' },
};

interface Feed {
  /** With its offset, "2026-12-28T08:08:43+09:00". */
  updatedAt?: string;
  lifts: { id: string; name: string; status: string }[];
  courses: { id: string; name: string; open?: boolean | null }[];
}

function feed(raw: RawResponses): Feed {
  if (!raw.official) throw new Error('yamaboku: missing "official" response');
  return JSON.parse(raw.official) as Feed;
}

const adapter: StatusAdapter = {
  sourceChangedAt: (raw) => feed(raw).updatedAt,
  parse(raw, _config, _failed, today) {
    const { updatedAt, lifts, courses } = feed(raw);
    const items = [
      ...withStates(
        lifts.map((l): SourceItem => ({ kind: 'lift', source_id: l.id, source_name: clean(l.name), ...(LIFT_STATES[l.status] ?? { status: 'unknown' }), raw_status: l.status })),
        'yamaboku: lifts',
      ),
      ...withStates(
        courses.map((c): SourceItem => ({ kind: 'run', source_id: c.id, source_name: clean(c.name), status: c.open === true ? 'open' : c.open === false ? 'closed' : 'unknown', raw_status: `open: ${c.open}` })),
        'yamaboku: courses',
      ),
    ];
    return onlyFromToday(items, updatedAt?.slice(0, 10), today);
  },
};

export default adapter;
