import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://system.shigakogen.gr.jp/api/lift, which https://www.shigakogen.gr.jp/lift_information/ loads. One entry
// per ski area with its lifts and courses, numbered separately over the whole resort. The numbers of the states are from
// that page's app.js; any other number is unknown.

type State = { label: string; status: ItemStatus; basis?: string };
const LIFT_STATES: Record<number, State> = {
  1: { label: '運行中', status: 'open' },
  2: { label: '運休中', status: 'closed' },
  3: { label: '準備中', status: 'closed', basis: 'being prepared to open' },
  4: { label: '閉鎖中', status: 'closed' },
  5: { label: '天候回復待', status: 'closed', basis: 'waiting for the weather' },
};
const COURSE_STATES: Record<number, State> = {
  1: { label: '全面滑走可能', status: 'open' },
  2: { label: '一部滑走可能', status: 'open', basis: 'partly open' },
  3: { label: '天候回復待', status: 'closed', basis: 'waiting for the weather' },
  4: { label: '滑走不可', status: 'closed' },
  5: { label: '準備中', status: 'closed', basis: 'being prepared to open' },
  6: { label: '閉鎖中', status: 'closed' },
};

interface Entry {
  id: string;
  name: { ja: string };
  status: number;
  biztime?: { open: string; close: string };
}
interface Area {
  name: { ja: string };
  lift: Entry[];
  course: Entry[];
}

/** NFKC because the names mix full-width and plain letters and brackets ("Ａコース", "Aコース"). */
const clean = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('shigakogen: missing "official" response');
    const areas = JSON.parse(raw.official) as Area[];
    const read = (kind: ItemKind, key: 'lift' | 'course', states: Record<number, State>): SourceItem[] => {
      const items = areas.flatMap((area) =>
        area[key].map((e): SourceItem => {
          const { label, ...state } = states[e.status] ?? { label: String(e.status), status: 'unknown' };
          // Empty times and 00:00-00:00 stand for no hours.
          const hours = parseTimeRange(`${e.biztime?.open}-${e.biztime?.close}`);
          return {
            kind,
            source_id: String(e.id),
            source_name: clean(e.name.ja),
            ...state,
            raw_status: label,
            sector: clean(area.name.ja),
            ...(hours ? { hours } : {}),
          };
        }),
      );
      if (!items.some((i) => i.status !== 'unknown')) throw new Error(`shigakogen: no ${kind}s with a state in the feed`);
      return items;
    };
    return [...read('lift', 'lift', LIFT_STATES), ...read('run', 'course', COURSE_STATES)];
  },
};

export default adapter;
