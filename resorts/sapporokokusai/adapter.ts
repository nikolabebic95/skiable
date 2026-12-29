import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://www.sapporo-kokusai.jp/slopes/ (Japanese): a table with the courses (○, △ or ×) and one with the lifts,
// which have today's hours or "運休". A third table, with the parks, isn't read. The page doesn't say when it was updated.

const RUN_STATES: Record<string, State> = {
  '○': { status: 'open' },
  '△': { status: 'open', basis: 'partly open' },
  '×': { status: 'closed' },
};

/** English names, from OpenStreetMap. */
const NAMES: Record<string, string> = {
  スカイキャビン8: 'Sky Cabin 8',
  メルヘンクワッドリフト: 'Märchen Quad',
  エコークワッドリフト: 'Echo Quad',
  ウッディーペアリフト: 'Woody Pair',
  スノーエスカレーター: 'Snow Escalator',
  林間コース: 'Forest Trail',
  メルヘンコース: 'Märchen Trail',
  ファミリーコース: 'Family Trail',
  ウッディコース: 'Woody Trail',
  エコーコース: 'Echo Trail',
  スイングコース: 'Swing Trail',
  ダウンヒルコース: 'Downhill',
};

function liftState(text: string): State {
  if (/^運行時間 \d/.test(text)) return { status: 'open' };
  return text === '運休' ? { status: 'closed' } : { status: 'unknown' };
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('sapporokokusai: missing "official" response');
    const $ = load(raw.official);
    const rows = (table: string, name: string) =>
      $(table)
        .find('tr')
        .toArray()
        .filter((el) => $(el).find('.course__detail-tag').length)
        .map((el) => ({ name: clean($(el).children(name).first().text()), text: clean($(el).find('.course__detail-tag').text()) }));
    const lifts = rows('.lift:has(h3:contains("リフト運行情報")) .lift-table', 'td').map(({ name, text }): SourceItem => {
      const hours = hoursOf(text);
      return { kind: 'lift', source_name: NAMES[name] ?? name, ...liftState(text), raw_status: text, ...(hours ? { hours } : {}) };
    });
    const runs = rows('table.course__detail', 'th').map(({ name, text }): SourceItem => ({ kind: 'run', source_name: NAMES[name] ?? name, ...(RUN_STATES[text] ?? { status: 'unknown' }), raw_status: text }));
    return [...withStates(lifts, 'sapporokokusai: lifts'), ...withStates(runs, 'sapporokokusai: courses')];
  },
};

export default adapter;