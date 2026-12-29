import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://togari.jp/winter/gelande/ (Japanese): per field a list of the lifts and one of the courses, each with a
// state as a class name and a text. The field for members only isn't on it. The page doesn't say when it was updated.

const STATES: Record<string, State> = {
  'is-on': { status: 'open' },
  'is-off': { status: 'closed' },
  'is-hold': { status: 'closed', basis: 'on hold' },
};

const FIELDS: Record<string, string> = { アースドラゴンフィールド: 'Earth Dragon Field', スカイドラゴンフィールド: 'Sky Dragon Field' };

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('togari: missing "official" response');
    const $ = load(raw.official);
    const rows = (heading: string, kind: SourceItem['kind']) =>
      $('.fstat__list > li')
        .toArray()
        .filter((el) => clean($(el).parent().prevAll('.fstat__kind').first().text()) === heading)
        .map((el): SourceItem => {
          const field = clean($(el).closest('.fstat').find('.fstat__name').text());
          return {
            kind,
            source_name: clean($(el).children('span').text()).replace(/\s*\(.*$/, ''), // "スパイクライン（モーグルコース）"
            sector: FIELDS[field] ?? field,
            ...(STATES[$(el).attr('class') ?? ''] ?? { status: 'unknown' }),
            raw_status: clean($(el).children('em').text()),
          };
        });
    return [...withStates(rows('リフト', 'lift'), 'togari: lifts'), ...withStates(rows('コース', 'run'), 'togari: courses')];
  },
};

export default adapter;