import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://winghills.net/snow/coursemap/ (Japanese): a table with the lifts and lists with the courses, each with
// an icon for its state. The only update time on the page is the weather's, so it isn't used.

/** By the icon's class. "stoped" is drawn as a triangle, and the course map shows such a course as open; it hasn't been
 *  seen on a lift, where it may as well mean that the lift is stopped. */
const STATES: Record<SourceItem['kind'], Record<string, State>> = {
  lift: { circle: { status: 'open' }, close: { status: 'closed' } },
  run: { circle: { status: 'open' }, stoped: { status: 'open', basis: 'partly open' }, close: { status: 'closed' } },
};

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('winghills: missing "official" response');
    const $ = load(raw.official);
    const iconIn = (el: Parameters<typeof $>[0]) => ($(el).find('.ic').attr('class') ?? '').replace(/^ic\s*/, '').trim();
    const lifts = $('.con_map .tbl_basic3 tr:has(td)')
      .toArray()
      .map((el): SourceItem => {
        const [name, state] = $(el).children('td').toArray();
        const icon = iconIn(state);
        const hours = hoursOf($(state).text());
        return { kind: 'lift', source_name: clean($(name).text()), ...(STATES.lift[icon] ?? { status: 'unknown' }), raw_status: icon, ...(hours ? { hours } : {}) };
      });
    const runs = $('.con_gere .box_info .item')
      .toArray()
      .map((el): SourceItem => {
        // "A1（タワーリングダウンヒル・上部）"; the mogul course has no code.
        const text = clean($(el).find('.txt_st').text());
        const m = /^([A-Z]\d+) ?\((.+)\)$/.exec(text);
        const icon = iconIn(el);
        return { kind: 'run', ...(m ? { source_id: m[1] } : {}), source_name: m ? m[2] : text, ...(STATES.run[icon] ?? { status: 'unknown' }), raw_status: icon };
      });
    return [...withStates(lifts, 'winghills: lifts'), ...withStates(runs, 'winghills: runs')];
  },
};

export default adapter;
