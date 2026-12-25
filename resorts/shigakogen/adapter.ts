import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.shigakogen.gr.jp/lift_information/. One section per ski area, each with a table of lifts and a
// table of courses. Lifts and courses are numbered separately, over the whole resort.
//
// States, by the page's own legend:
//   lifts:   運行中 running | 天候の回復待ち waiting for the weather | 準備中 being prepared | 運休中 not running
//   courses: 全面滑走可能 fully open | 一部滑走可能 partly open | 天候回復待ち waiting for the weather | 準備中 being prepared |
//            滑走不可 not skiable | 閉鎖中 closed
//   anything else, like 不定期 (a lift that runs irregularly), says neither open nor closed -> unknown

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  運行中: { status: 'open' },
  全面滑走可能: { status: 'open' },
  一部滑走可能: { status: 'open', basis: 'partly open' },
  準備中: { status: 'closed', basis: 'being prepared to open' },
  天候の回復待ち: { status: 'closed', basis: 'waiting for the weather' },
  天候回復待ち: { status: 'closed', basis: 'waiting for the weather' },
  運休中: { status: 'closed' },
  滑走不可: { status: 'closed' },
  閉鎖中: { status: 'closed' },
};
const TABLES: [string, ItemKind][] = [['--lift', 'lift'], ['--course', 'run']];

/** NFKC because the page mixes full-width and plain letters and brackets ("Ａコース", "Aコース"). */
const clean = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('shigakogen: missing "official" response');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    $('section.p-sakudo-status__row').each((_, section) => {
      const sector = clean($(section).find('.p-sakudo-status-header .p-sakudo-status-resort__name').first().text());
      for (const [table, kind] of TABLES) {
        $(section).find(`.p-sakudo-status-segment.${table} tbody tr`).each((_, tr) => {
          const name = clean($(tr).find('strong').first().text());
          if (!name) return;
          const state = clean($(tr).find('.status').first().text());
          // "～" and "00:00～00:00" stand for no hours.
          const hours = parseTimeRange($(tr).find('.biztime').text().replace(/[～〜]/g, '-'));
          items.push({
            kind,
            source_id: clean($(tr).find('.courseId').first().text()),
            source_name: name,
            ...(STATES[state] ?? { status: 'unknown' }),
            raw_status: state,
            sector,
            ...(hours ? { hours } : {}),
          });
        });
      }
    });
    for (const [, kind] of TABLES) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`shigakogen: no ${kind}s with a state on the page`);
    }
    return items;
  },
};

export default adapter;
