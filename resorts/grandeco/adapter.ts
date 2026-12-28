import { load } from 'cheerio';
import type { ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://grandecoresort.co.jp/snow/course/ (Japanese, course names in English): tables with the lifts and their
// planned hours, the parks, which aren't read, and the courses. Lifts say they run early in the morning, before they do.

const STATES: Record<string, State> = {
  '-good': { status: 'open' },
  '-soso': { status: 'open', basis: 'partly open' },
  '-bad': { status: 'closed' },
};

/** "2026-12-29 06:13:12" */
const updated = ($: ReturnType<typeof load>) =>
  /\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/.exec(clean($('.container-lastupdate em').first().text()))?.[0].replace(' ', 'T');

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    if (!raw.official) throw new Error('grandeco: missing "official" response');
    const $ = load(raw.official);
    const rows = (kind: ItemKind, heading: string) =>
      $('table.-course')
        .filter((_, table) => clean($(table).find('th').first().text()) === heading)
        .find('td.course')
        .toArray()
        .map((el): SourceItem => {
          const state = $(el).find('.status');
          const hours = hoursOf($(el).find('.time').text());
          return {
            kind,
            // Without the lift's number in front of the name
            source_name: clean($(el).find('.label').contents().not('span').text()),
            ...(STATES[/-\w+/.exec(state.attr('class') ?? '')?.[0] ?? ''] ?? { status: 'unknown' }),
            raw_status: clean(state.text()),
            ...(hours ? { hours } : {}),
          };
        });
    const lifts = withStates(rows('lift', 'ゴンドラ・リフト状況'), 'grandeco: lifts');
    const runs = withStates(rows('run', 'コース'), 'grandeco: courses');
    return onlyFromToday([...lifts, ...runs], updated($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => updated(load(raw.official ?? '')),
};

export default adapter;
