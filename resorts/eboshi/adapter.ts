import { load } from 'cheerio';
import type { ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://eboshi.co.jp/winter/condition/ (Japanese): a table with the lifts, their planned hours and state, and
// one with the courses, whose last rows, without a number, are the parks. Three courses share number 1.

const STATES: Record<string, State> = {
  // The page was only seen before opening, so the word for a running lift is one of these.
  運行中: { status: 'open' },
  運転中: { status: 'open' },
  営業中: { status: 'open' },
  準備中: { status: 'closed', basis: 'being prepared' },
  運休: { status: 'closed' },
  '◯': { status: 'open' },
  '×': { status: 'closed' },
};

/** "更新日時：2026/12/29 7:30" */
function updated($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{4})\/(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d{2})/.exec(clean($('.txt-update').first().text()));
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    if (!raw.official) throw new Error('eboshi: missing "official" response');
    const $ = load(raw.official);
    const rows = (kind: ItemKind, table: string) =>
      $(`${table} tr:has(.txt-title)`)
        .toArray()
        .filter((el) => !$(el).find('.txt-num.none').length)
        .map((el): SourceItem => {
          const title = $(el).find('.txt-title');
          const text = clean($(el).children('td').last().text());
          const hours = kind === 'lift' ? hoursOf(title.find('.small').text()) : undefined;
          return { kind, source_name: clean(title.contents().not('.small').text()), ...(STATES[text] ?? { status: 'unknown' }), raw_status: text, ...(hours ? { hours } : {}) };
        });
    const lifts = withStates(rows('lift', '.tbl-status:not(.s02)'), 'eboshi: lifts');
    const runs = withStates(rows('run', '.tbl-status.s02'), 'eboshi: courses');
    return onlyFromToday([...lifts, ...runs], updated($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => updated(load(raw.official ?? '')),
};

export default adapter;
