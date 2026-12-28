import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: the JSON behind https://www.hachi-hachikita.co.jp/hachi/slope.html and /hachikita/slope.html. Each area has one
// numbered list, "couse_name1" (sic) and so on, with its runs, parks and lifts.
// The pages say that from 16:00 to 7:00 it's the plan for the next day. The feed only has the date of the last change, so
// anything open says so.

const PLAN = "from 16:00 this is the resort's plan for the next day";
/** 0 is shown as "-", without saying what that means, so it's unknown. */
const STATES: Record<string, State & { label: string }> = {
  1: { label: '×', status: 'closed' },
  2: { label: '△', status: 'open', basis: `partly open; ${PLAN}` },
  3: { label: '○', status: 'open', basis: PLAN },
};
const AREAS = { 1: ['hachi', 'Hachi Kogen'], 2: ['hachikita', 'Hachikita'] } as const;

interface Feed {
  Conditions: Record<keyof typeof AREAS, { Condition: Record<string, string | null> }>;
}

function areas(raw: RawResponses) {
  if (!raw.official) throw new Error('hachi: missing "official" response');
  const { Conditions } = JSON.parse(raw.official) as Feed;
  return ([1, 2] as const).map((n) => {
    const list = Conditions?.[n]?.Condition;
    if (!list) throw new Error(`hachi: no list for area ${n}`);
    return { list, key: AREAS[n][0], sector: AREAS[n][1], changed: list.today ?? undefined };
  });
}

const adapter: StatusAdapter = {
  /** The older of the two areas' dates. */
  sourceChangedAt(raw) {
    const dates = areas(raw).map((a) => a.changed);
    return dates.every(Boolean) ? `${dates.sort()[0]}T00:00:00` : undefined;
  },
  parse(raw, _config, _failed, today) {
    return areas(raw).flatMap(({ list, key, sector, changed }) => {
      const items = Object.keys(list).flatMap((field): SourceItem[] => {
        const n = /^couse_name(\d+)$/.exec(field)?.[1];
        const name = clean(list[field] ?? '');
        if (!n || !name) return [];
        const code = list[`couse_condition${n}`] ?? '';
        const { label, ...state } = STATES[code] ?? { label: code === '0' ? '-' : code, status: 'unknown' };
        // Named rather than numbered ids, so that a renumbered list can't put a state on the wrong line.
        return [{ kind: name.endsWith('リフト') ? 'lift' : 'run', source_id: `${key}/${name}`, source_name: name, ...state, raw_status: label, sector }];
      });
      return onlyFromToday(withStates(items, `hachi: ${sector}`), changed, today);
    });
  },
};

export default adapter;
