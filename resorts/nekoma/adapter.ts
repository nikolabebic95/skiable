import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';
import { inRecentYear } from '../_shared/yearless.ts';

// Source: https://www.nekoma.co.jp/liftguide/ (Japanese, names also in English). The lists under the map: lifts with a
// circle or cross and the day's hours, courses and parks (tree runs, hike-up areas) with a state as a class name. Lifts
// get their circle early in the morning, before they run. The legend also has 見合わせ (on hold) for lifts, but how the
// list shows that wasn't known when this was written.

const LIFT_STATES: Record<string, State> = {
  circle: { status: 'open' },
  cross: { status: 'closed' },
};
const RUN_STATES: Record<string, State> = {
  'is-open': { status: 'open' },
  // The site's name for 見合わせ, "on hold"; not partly open.
  'is-partialyclose': { status: 'closed', basis: 'on hold' },
  'is-closed': { status: 'closed' },
};
const AREAS: Record<string, string> = { is_north: 'North', is_south: 'South' };

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('nekoma: missing "official" response');
  return load(raw.official);
}

/** "最終更新：12/29 05:34" */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d{2})/.exec(clean($('.weatherHeader_update').first().text()));
  return m ? inRecentYear(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])) : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    /** Its area; none for what is in both. */
    const sectorOf = (el: Parameters<typeof $>[0]) => {
      const areas = $(el as never).find('.c-areaTag').toArray().map((tag) => AREAS[/is_\w+/.exec($(tag).attr('class') ?? '')?.[0] ?? '']);
      return areas.length === 1 && areas[0] ? { sector: areas[0] } : {};
    };
    const lifts = $('.statusTab_liftNode')
      .toArray()
      .map((el): SourceItem => {
        const name = $(el).find('.liftText_name');
        const state = $(el).find('.liftStatus img').attr('alt') ?? '';
        // Some hours have a half-width katakana dash: "8:30ｰ15:30"
        const hours = hoursOf(clean($(el).find('.listTime').text()).replace('ー', '-'));
        return {
          kind: 'lift',
          source_id: clean(name.find('.c-content-inline-jp').text()),
          source_name: clean(name.find('.c-content-inline-en').text()),
          ...(LIFT_STATES[state] ?? { status: 'unknown' }),
          raw_status: state,
          ...sectorOf(el),
          ...(hours ? { hours } : {}),
        };
      });
    const runs = $('.statusNode')
      .toArray()
      .map((el): SourceItem => {
        const state = $(el).find('.statusStat_open');
        return {
          kind: 'run',
          source_id: $(el).attr('data-id'),
          source_name: clean($(el).find('.statusName .c-content-inline-en').text()),
          ...(RUN_STATES[(state.attr('class') ?? '').replace('statusStat_open', '').trim()] ?? { status: 'unknown' }),
          raw_status: clean(state.text()),
          ...sectorOf(el),
        };
      });
    return onlyFromToday([...withStates(lifts, 'nekoma: lifts'), ...withStates(runs, 'nekoma: runs')], changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
