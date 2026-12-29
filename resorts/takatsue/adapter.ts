import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, withStates } from '../_shared/japanese-pages.ts';

// Source: https://www.takatsue.jp/gelande/ (Japanese): lists of the courses and the lifts, each open or closed as a class
// name. The date and time on the page are those of the request, so they don't say when it was updated.

/** English names, from OpenStreetMap. */
const NAMES: Record<string, string> = {
  第1ペアリフト: 'No. 1 Pair Lift',
  第2ペアリフト: 'No. 2 Pair Lift',
  第3ペアリフト: 'No. 3 Pair Lift',
  第4ペアリフト: 'No. 4 Pair Lift',
  第6シングルリフト: 'No. 6 Single Lift',
  スカイロード1: 'Sky Road 1',
  スカイロード2: 'Sky Road 2',
  トリプル1: 'Triple 1',
};

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('takatsue: missing "official" response');
    const $ = load(raw.official);
    const items = $('.course-item')
      .toArray()
      .map((el): SourceItem => {
        const name = clean($(el).children('span').children('span').last().text());
        const css = $(el).children('.status').attr('class') ?? '';
        return {
          kind: $(el).closest('#lift-status').length ? 'lift' : 'run',
          source_name: NAMES[name] ?? name,
          status: /\bstatus--open\b/.test(css) ? 'open' : /\bstatus--close\b/.test(css) ? 'closed' : 'unknown',
        };
      });
    return [
      ...withStates(items.filter((i) => i.kind === 'lift'), 'takatsue: lifts'),
      ...withStates(items.filter((i) => i.kind === 'run'), 'takatsue: courses'),
    ];
  },
};

export default adapter;