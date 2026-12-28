import { load } from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://alpenblick-resort.com/ski (Japanese): a table with the lifts, one with the parks, which aren't read,
// and one with the courses. Hours are for the whole resort. The page doesn't say when it was updated, and leaves the
// day's states on overnight.

const STATES: Record<string, State> = {
  運行中: { status: 'open' },
  運行停止: { status: 'closed' },
  滑走可能: { status: 'open' },
  滑走不可: { status: 'closed' },
};

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('alpenblick: missing "official" response');
    const $ = load(raw.official);
    // Every picture has a copy for browsers without scripts, which cheerio takes as text.
    $('noscript').remove();
    // "営業時間／AM8:30 - PM4:00"
    const hours = parseTimeRange(clean($('.status .hour').first().text()).replace(/([AP]M)\s*(\d{1,2}:\d{2})/g, '$2 $1'));
    const rows = (kind: ItemKind, table: string, name: string) =>
      $(`table.${table} tr`)
        .toArray()
        .map((el): SourceItem => {
          const th = $(el).children('th');
          // Lifts have a picture of their number, courses the number itself.
          const number = kind === 'lift' ? /num0*(\d+)\.png/.exec($.html(th))?.[1] : clean(th.find('.num').text());
          const text = clean($(el).children('td').text());
          return {
            kind,
            ...(number ? { source_id: number } : {}),
            source_name: clean(th.find(name).text()),
            ...(STATES[text] ?? { status: 'unknown' }),
            raw_status: text,
            ...(kind === 'lift' && hours ? { hours } : {}),
          };
        });
    return [...withStates(rows('lift', 'table01', '.num_ttl'), 'alpenblick: lifts'), ...withStates(rows('run', 'table03', '.t_ttl'), 'alpenblick: courses')];
  },
};

export default adapter;
