import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://www.meihoski.co.jp/winter/gelande/ (Japanese): cards with the courses and a table with the lifts. The
// pictures on the course map say "open" for every course, whatever the cards say, so they aren't read. The page doesn't
// say when it was updated.

const STATES: Record<string, State> = {
  OPEN: { status: 'open' },
  'PARTIAL OPEN': { status: 'open', basis: 'partly open' },
  CLOSE: { status: 'closed' },
};

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('meiho: missing "official" response');
    const $ = load(raw.official);
    // The cards without an id are parks and mogul lines, some with a course's name.
    const runs = $('.p-gelandeCourse__item[id]')
      .toArray()
      .map((el): SourceItem => {
        const text = clean($(el).find('.p-gelandeCourse__statusText').text());
        return {
          kind: 'run',
          source_id: $(el).attr('id'),
          source_name: clean($(el).find('.p-gelandeCourse__name').text()),
          ...(STATES[text] ?? { status: 'unknown' }),
          raw_status: text,
        };
      });
    const lifts = $('#link_lifttimetable tr:has(.p-gelandeCourse__statusLift)')
      .toArray()
      .map((el): SourceItem => {
        const text = $(el).find('.p-gelandeCourse__statusLiftIcon').attr('alt') ?? '';
        const [weekday, weekend] = clean($(el).children('td').first().text()).split('土日祝').map(hoursOf);
        // Which of the two applies depends on Japan's public holidays too, so only when they agree.
        const hours = weekday && weekday.opens === weekend?.opens && weekday.closes === weekend.closes ? weekday : undefined;
        return {
          kind: 'lift',
          source_name: clean($(el).children('th').eq(1).text()),
          ...(STATES[text] ?? { status: 'unknown' }),
          raw_status: text,
          ...(hours ? { hours } : {}),
        };
      })
      // The table ends in an empty row.
      .filter((i) => i.source_name);
    return [...withStates(lifts, 'meiho: lifts'), ...withStates(runs, 'meiho: runs')];
  },
};

export default adapter;
