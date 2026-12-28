import { load } from 'cheerio';
import type { ItemKind, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://ontakeskijo.com/ (Japanese): the front page lists the lifts (A-C) and the courses (1-16), numbered as on
// the course map, each with a circle or a cross. Staff set the day's states before opening, so a lift can have a circle
// before it starts. The page has no lift hours.

const STATES: Record<string, State> = {
  '◯': { status: 'open' },
  '×': { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('ontake: missing "official" response');
  return load(raw.official);
}

/** "2026.12.29 06:45 更新" */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{4})\.(\d{2})\.(\d{2}) (\d{2}:\d{2}) ?更新/.exec(clean($('.ski-area-info__map').text()));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const rows = (kind: ItemKind, sections: string) =>
      $(sections)
        .find('.operation-table__inner')
        .toArray()
        .map((el): SourceItem => {
          // The symbol, followed by the same in words for screen readers.
          const text = clean($(el).find('.operation-table__active').text());
          return {
            kind,
            source_id: clean($(el).find('.operation-table__number').text()),
            source_name: clean($(el).find('.operation-table__name').text()),
            ...(STATES[text.charAt(0)] ?? { status: 'unknown' }),
            raw_status: text,
          };
        });
    const lifts = withStates(rows('lift', '.ski-area-info__sub-section.lift'), 'ontake: lifts');
    const runs = withStates(rows('run', '.ski-area-info__sub-section.course, .ski-area-info__sub-section.champion_course'), 'ontake: courses');
    return onlyFromToday([...lifts, ...runs], changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
