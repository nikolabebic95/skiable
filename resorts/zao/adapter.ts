import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, withStates, type State } from '../_shared/japanese-pages.ts';

// Sources: two pages of the lift companies' site, https://zaomountainresort.com/ropeway-lift-information/ (number, name,
// state, hours) and https://zaomountainresort.com/course-gelande-infomation/ (name, state, comment). Neither says when
// it was updated.

const LIFT_STATES: Record<string, State> = {
  運行中: { status: 'open' },
  営業中: { status: 'open' },
  平常運転: { status: 'open' },
  運転見合わせ: { status: 'closed', basis: 'temporarily stopped' },
  本日営業終了: { status: 'closed', basis: 'closed for the day' },
  運休中: { status: 'closed' },
};
const RUN_STATES: Record<string, State> = {
  営業中: { status: 'open' },
  閉鎖中: { status: 'closed' },
};

function page(raw: RawResponses, key: string) {
  if (!raw[key]) throw new Error(`zao: missing "${key}" response`);
  return load(raw[key]);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $l = page(raw, 'lifts');
    const lifts = $l('tr:has(> td.num)')
      .toArray()
      .map((el): SourceItem => {
        const cell = (name: string) => clean($l(el).children(`td.${name}`).text());
        const hours = hoursOf(cell('time'));
        return {
          kind: 'lift',
          source_id: cell('num'),
          source_name: cell('name'),
          ...(LIFT_STATES[cell('jyoko')] ?? { status: 'unknown' }),
          raw_status: cell('jyoko'),
          ...(hours ? { hours } : {}),
        };
      });
    const $r = page(raw, 'courses');
    const runs = $r('table.tbl_course tr:has(> td.kahi)')
      .toArray()
      .map((el): SourceItem => {
        const cell = (name: string) => clean($r(el).children(`td.${name}`).text());
        const state = RUN_STATES[cell('kahi')] ?? { status: 'unknown' };
        // "一部滑走可" and "一部滑走不可": part of it can, or can't, be skied
        const partly = state.status === 'open' && cell('yukishitsu').includes('一部滑走');
        return {
          kind: 'run',
          source_name: cell('name'),
          ...state,
          ...(partly ? { basis: 'partly open' } : {}),
          raw_status: [cell('kahi'), cell('yukishitsu')].filter(Boolean).join(' '),
        };
      });
    return [...withStates(lifts, 'zao: lifts'), ...withStates(runs, 'zao: runs')];
  },
};

export default adapter;
