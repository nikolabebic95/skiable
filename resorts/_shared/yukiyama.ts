// Japanese resorts that enter their lifts and courses in Yukiyama. Their own websites load the same feed, one request
// per ski area for its lifts and one for its courses:
//   https://web-api.yukiyama.biz/web-api/latest-facility/backward?skiareaId=<area>&facilityType=lift|course
// What the states mean is from the script those websites share (yukiyama_api.js); any other state is unknown.
//
// Each item says when it last changed. Some areas in Yukiyama are no longer kept up to date, so look at that before
// adding one.
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { Hours, ItemKind, ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

type State = { status: ItemStatus; basis?: string };
const STATES: Record<ItemKind, Record<string, State>> = {
  lift: {
    OPERATING: { status: 'open' },
    OPERATION_SLOWED: { status: 'open', basis: 'running slowly' },
    STANDBY: { status: 'closed', basis: 'waiting to start' },
    OPERATION_TEMPORARILY_SUSPENDED: { status: 'closed', basis: 'temporarily stopped' },
    SUSPENDED: { status: 'closed' },
    TODAY_CLOSED: { status: 'closed', basis: 'closed for the day' },
  },
  run: {
    OPEN: { status: 'open' },
    CLOSED: { status: 'closed' },
    HOLD: { status: 'closed', basis: 'temporarily closed' },
    COMING_SOON: { status: 'closed', basis: 'not open yet' },
    // The websites' script spells it like this, the feed as above.
    COMMING_SOON: { status: 'closed', basis: 'not open yet' },
  },
};

interface Facility {
  id: number;
  name: string;
  comment?: string | null;
  status: string;
  start_time?: string | null;
  end_time?: string | null;
  /** UTC, e.g. "2026-12-28T01:19:11.000000Z". */
  updateDate?: string | null;
}

const KINDS = [
  ['lift', 'lifts'],
  ['run', 'courses'],
] as const;

/** NFKC because names and times mix full-width and plain characters ("５線サウス", "９:00"). */
const clean = (s: string | null | undefined) => (s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();

function hoursOf(f: Facility): Hours | undefined {
  // A lift that is out of service keeps the hours it had when it last ran, often last season.
  if (f.status === 'SUSPENDED') return undefined;
  const hours = parseTimeRange(`${clean(f.start_time)}-${clean(f.end_time)}`);
  // Ishiuchi Maruyama enters 1:00-1:05 for no hours.
  return hours && hours.opens >= '04:00' ? hours : undefined;
}

const facilities = (body: string) => (JSON.parse(body) as { results: Facility[] }).results;

function items(kind: ItemKind, body: string): SourceItem[] {
  const list = facilities(body).map((f): SourceItem => {
    const state = STATES[kind][f.status] ?? { status: 'unknown' };
    // "一部滑走可能": partly skiable
    const partly = kind === 'run' && state.status === 'open' && /一部滑走/.test(clean(f.comment));
    const hours = hoursOf(f);
    return {
      kind,
      source_id: String(f.id),
      source_name: clean(f.name),
      ...state,
      ...(partly ? { basis: 'partly open' } : {}),
      raw_status: f.status,
      ...(hours ? { hours } : {}),
    };
  });
  if (!list.some((i) => i.status !== 'unknown')) throw new Error('nothing with a state in the feed');
  return list;
}

/**
 * The adapter for a resort with one area, from the sources `lifts` and `courses`; or with several, given as area number
 * and name, from `lifts_<number>` and `courses_<number>`. Mark those `optional`, so that one failing doesn't hold up
 * the others.
 */
export function yukiyamaAdapter(id: string, areas?: Record<number, string>) {
  const parts = areas ? Object.entries(areas).map(([area, sector]) => ({ suffix: `_${area}`, sector })) : [{ suffix: '', sector: undefined }];

  return {
    parse(raw: RawResponses, config: ResortConfig, failed?: (sourceKey: string, why: string) => void) {
      const all = parts.flatMap(({ suffix, sector }) =>
        KINDS.flatMap(([kind, name]) => {
          const key = `${name}${suffix}`;
          const optional = config.status_sources.some((s) => s.key === key && s.optional);
          if (!raw[key] && optional) return [];
          try {
            if (!raw[key]) throw new Error('no response');
            return items(kind, raw[key]).map((i) => ({ ...i, ...(sector ? { sector } : {}), ...(optional ? { source_key: key } : {}) }));
          } catch (e) {
            const why = (e as Error).message;
            if (!optional) throw new Error(`${id}: "${key}": ${why}`);
            failed?.(key, why);
            return [];
          }
        }),
      );
      if (!all.length) throw new Error(`${id}: no lifts or courses from any area`);
      return all;
    },

    /**
     * The last change in any of the areas. It only moves when someone edits an item, and an area where nothing changes
     * can go two days without that (Hakuba Cortina), so one area standing still doesn't mean it's frozen.
     */
    sourceChangedAt(raw: RawResponses) {
      return Object.values(raw)
        .flatMap((body) => facilities(body).flatMap((f) => f.updateDate ?? []))
        .sort()
        .at(-1);
    },
  } satisfies StatusAdapter;
}
