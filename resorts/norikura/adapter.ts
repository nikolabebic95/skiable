import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://www.brnorikura.jp/course/ (Japanese): a table with the lifts, their planned hours and state, and lists
// of the courses by level. Each has its own time of the last update. The numbers in the course list aren't read: they
// aren't those on the resort's map, and one is there twice.

const LIFT_STATES: Record<string, State> = {
  '-running': { status: 'open' },
  '-standby': { status: 'closed', basis: 'being prepared' },
  '-stopped': { status: 'closed' },
};
const RUN_STATES: Record<string, State> = {
  '-open': { status: 'open' },
  '-closed': { status: 'closed' },
};

function page(raw: { official?: string }) {
  if (!raw.official) throw new Error('norikura: missing "official" response');
  return load(raw.official);
}

/** "2026.12.29（火） 7:27 更新" */
function liftsUpdated($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{4})\.(\d{1,2})\.(\d{1,2})\D+(\d{1,2}):(\d{2})/.exec(clean($('.courseToday-updated').first().text()));
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00` : undefined;
}

/** datetime="2026-12-29T07:26:33+09:00" */
const runsUpdated = ($: ReturnType<typeof load>) =>
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.exec($('.courseCondition-updated time').first().attr('datetime') ?? '')?.[0];

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const stateOf = (el: ReturnType<typeof $>, states: Record<string, State>) => ({
      ...(states[/ (-\w+)/.exec(el.attr('class') ?? '')?.[1] ?? ''] ?? { status: 'unknown' as const }),
      raw_status: clean(el.text()),
    });
    const lifts = $('.courseLiftCard-table')
      .first()
      .find('tr:has(.courseLiftCard-name)')
      .toArray()
      .map((el): SourceItem => {
        const hours = hoursOf(clean($(el).find('.courseLiftCard-hours').text()).replace('–', '-'));
        return {
          kind: 'lift',
          source_name: clean($(el).find('.courseLiftCard-name').text()),
          ...stateOf($(el).find('.courseLiftCard-pill'), LIFT_STATES),
          ...(hours ? { hours } : {}),
        };
      });
    const runs = $('.courseList-row')
      .toArray()
      .map((el): SourceItem => ({ kind: 'run', source_name: clean($(el).find('.courseList-name').text()), ...stateOf($(el).find('.courseList-badge'), RUN_STATES) }));
    return [
      ...onlyFromToday(withStates(lifts, 'norikura: lifts'), liftsUpdated($)?.slice(0, 10), today),
      ...onlyFromToday(withStates(runs, 'norikura: courses'), runsUpdated($)?.slice(0, 10), today),
    ];
  },

  sourceChangedAt(raw) {
    const $ = page(raw);
    return [liftsUpdated($), runsUpdated($)].filter((t) => t !== undefined).sort().at(-1);
  },
};

export default adapter;
