// Lapland Resorts, whose sites riksgransen.se and bjorkliden.com get their status page from a JSON of their own:
//   {"storm_closure":{"active":false,"since":null},"sections":{
//     "lifts":{"reported_at":"2026-12-27T08:31:13Z","items":[{"name":"Rakkasliften","status":"open","reasons":[],
//       "open_hours":[{"day":5,"open":"10:00","close":"15:00","evening_open":null,"evening_close":null}, …]}, …]},
//     "pistes":{…},"offpiste":{…},"tracks":{…}}}
// Staff send in a report, and its states stay as they were until the next one, also when the lifts stop for the day or
// the season. So a report from before the season isn't used, and an open lift or run is only open on the day of the
// report. Off-piste areas nobody reported on have no state. "day" is 1 for Monday.
//
// Left out: "tracks", which are cross-country. The ids are the feed's own, not the piste numbers.
import { localDate } from '../../scripts/lib/schedule.ts';
import type { Hours, ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

interface Item {
  name: string;
  status: string | null;
  reasons?: string[];
  open_hours?: { day: number; open: string; close: string; evening_open: string | null; evening_close: string | null }[];
}
interface Section {
  reported_at: string | null;
  items: Item[];
}
interface Feed {
  storm_closure?: { active: boolean };
  sections: Record<'lifts' | 'pistes' | 'offpiste', Section>;
}

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  not_prepared: { status: 'open', basis: 'not prepared' }, // the feed counts it as open
  closed: { status: 'closed' },
};
const REASONS: Record<string, string> = { weather: 'closed because of the weather', technical: 'closed for technical reasons' };

function readFeed(raw: RawResponses, config: ResortConfig): Feed {
  if (!raw.laplandresorts) throw new Error(`${config.id}: missing "laplandresorts" response`);
  const feed = JSON.parse(raw.laplandresorts) as Feed;
  for (const key of ['lifts', 'pistes', 'offpiste'] as const) {
    if (!feed.sections?.[key]?.items?.length) throw new Error(`${config.id}: no ${key} in the feed`);
  }
  return feed;
}

function hoursFor(item: Item, today: string): Hours | undefined {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay() || 7;
  const day = item.open_hours?.find((h) => h.day === weekday);
  if (!day) return undefined;
  const evening = day.evening_open && day.evening_close ? { note: `also ${day.evening_open}–${day.evening_close}` } : {};
  return { opens: day.open, closes: day.close, ...evening };
}

/** The adapter for a resort whose season starts on `seasonStarts` (YYYY-MM-DD), which the feed doesn't say. */
export function laplandResortsAdapter(seasonStarts: string) {
  return {
    parse(raw: RawResponses, config: ResortConfig, _failed: unknown, today: string): SourceItem[] {
      const { sections, storm_closure } = readFeed(raw, config);

      const read = (key: keyof Feed['sections']) => {
        const { reported_at, items } = sections[key];
        const reported = reported_at ? localDate(new Date(reported_at), config.timezone) : undefined;
        const current = reported === today;
        return items.map((item): SourceItem => {
          const known = STATES[item.status ?? ''];
          const reason = known?.status === 'closed' ? item.reasons?.map((r) => REASONS[r]).find(Boolean) : undefined;
          let state: { status: ItemStatus; basis?: string } = known ? { ...known, ...(reason ? { basis: reason } : {}) } : { status: 'unknown' };
          const old = reported ? `not updated since ${reported}` : 'not reported yet';
          if (!current && today < seasonStarts) state = { status: 'closed', basis: `the season starts on ${seasonStarts}` };
          else if (!reported || (!current && reported < seasonStarts)) state = { status: 'unknown', basis: old };
          else if (state.status === 'open' && !current) state = { status: 'unknown', basis: old };
          else if (state.status === 'open' && storm_closure?.active) state = { status: 'unknown', basis: 'the resort reports a storm closure' };
          const hours = current && key === 'lifts' ? hoursFor(item, today) : undefined;
          return {
            kind: key === 'lifts' ? 'lift' : 'run',
            source_name: item.name.replace(/\s+/g, ' ').trim(),
            ...state,
            raw_status: item.status ?? '',
            ...(key === 'offpiste' ? { sector: 'Off-piste' } : {}),
            ...(hours ? { hours } : {}),
          };
        });
      };

      for (const key of ['lifts', 'pistes'] as const) {
        if (!sections[key].items.some((i) => STATES[i.status ?? ''])) throw new Error(`${config.id}: no ${key} with a known state in the feed`);
      }
      return [...read('lifts'), ...read('pistes'), ...read('offpiste')];
    },

    /** The older of the two reports that matter most. */
    sourceChangedAt(raw: RawResponses, config: ResortConfig): string | undefined {
      const { lifts, pistes } = readFeed(raw, config).sections;
      return lifts.reported_at && pistes.reported_at ? [lifts.reported_at, pistes.reported_at].sort()[0] : undefined;
    },
  } satisfies StatusAdapter;
}
