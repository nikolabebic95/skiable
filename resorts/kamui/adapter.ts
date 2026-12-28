import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://www.kamui-skilinks.com/today/ (Japanese, courses also in English). Lifts and courses are lists with the
// state as a class name. "caution" is in the page's legend and stylesheet, but nothing had it when this was written: for a
// lift the legend calls it 一時見合わせ (temporarily held), for a course CAUTION, next to OPEN and CLOSED.

const LIFT_STATES: Record<string, State> = {
  running: { status: 'open' },
  caution: { status: 'closed', basis: 'temporarily stopped' },
  closed: { status: 'closed' },
};
const RUN_STATES: Record<string, State> = {
  open: { status: 'open' },
  caution: { status: 'open', basis: 'open with caution' },
  closed: { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('kamui: missing "official" response');
  return load(raw.official);
}

/** "2026.12.28 07:26 更新" */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{4})\.(\d{2})\.(\d{2}) (\d{2}:\d{2}) 更新/.exec(clean($('.today-page__mountain-stamp').first().text()));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const stateOf = (el: ReturnType<typeof $>) => /-status--(\w+)/.exec(el.attr('class') ?? '')?.[1] ?? '';
    const lifts = $('.today-page__lift-item')
      .toArray()
      .map((el): SourceItem => {
        const state = stateOf($(el).find('.today-page__lift-status'));
        const hours = hoursOf(clean($(el).find('.today-page__lift-hours').text()).replace(/^運行時間:/, ''));
        return {
          kind: 'lift',
          source_name: clean($(el).find('.today-page__lift-name').text()),
          ...(LIFT_STATES[state] ?? { status: 'unknown' }),
          raw_status: state,
          ...(hours ? { hours } : {}),
        };
      });
    const runs = $('.today-page__course-item')
      .toArray()
      .map((el): SourceItem => {
        const text = (name: string) => clean($(el).find(`.today-page__course-${name}`).text());
        const state = stateOf($(el).find('.today-page__course-status'));
        return {
          kind: 'run',
          source_id: text('number'),
          source_name: text('name-en') || text('name'),
          ...(RUN_STATES[state] ?? { status: 'unknown' }),
          raw_status: state,
        };
      });
    return onlyFromToday([...withStates(lifts, 'kamui: lifts'), ...withStates(runs, 'kamui: runs')], changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
