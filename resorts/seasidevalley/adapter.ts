import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://seasidevalley.com/ (Japanese): the front page has a table with the lifts: a mark, for one that runs
// also the day it's about and its hours, and above it the time staff last changed it. The remarks aren't read. It has no
// list of courses.

const STATES: Record<string, State> = {
  '〇': { status: 'open' },
  '△': { status: 'closed', basis: 'on hold' },
  '×': { status: 'closed' },
};

const NAMES: Record<string, string> = {
  第1クワッドリフト: 'No. 1 Quad',
  第2ペアリフト: 'No. 2 Pair',
  第3ペアリフト: 'No. 3 Pair',
  第5ペアリフト: 'No. 5 Pair',
  第6ペアリフト: 'No. 6 Pair',
};

function changedAt(html: string | undefined): string | undefined {
  const $ = load(html ?? '');
  const text = clean($('p.txt:contains("リフト運行状況")').next('p.date').text());
  const m = /(\d{4})年(\d{1,2})月(\d{1,2})日 (\d{1,2}):(\d{2})/.exec(text);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00` : undefined;
}

/** "〇12月29日運行予定。(29日の営業時間・営業開始予定8:30分~営業終了16:00分)" */
function readState(text: string, today: string | undefined): Pick<SourceItem, 'status' | 'basis' | 'hours'> {
  const state = STATES[text.charAt(0).replace(/[○◯]/, '〇')] ?? { status: 'unknown' };
  if (state.status !== 'open') return state;
  const day = /(\d{1,2})月(\d{1,2})日/.exec(text);
  if (day && today && `${day[1].padStart(2, '0')}-${day[2].padStart(2, '0')}` !== today.slice(5)) {
    return { status: 'unknown', basis: 'the list is for another day' };
  }
  const hours = hoursOf(text.replace(/(\d)分/g, '$1').replace(/営業終了/g, ''));
  return { ...state, ...(text.includes('準備でき次第') ? { basis: 'opens once ready' } : {}), ...(hours ? { hours } : {}) };
}

const adapter: StatusAdapter = {
  sourceChangedAt: (raw) => changedAt(raw.official),
  parse(raw, _config, _failed, today) {
    if (!raw.official) throw new Error('seasidevalley: missing "official" response');
    const $ = load(raw.official);
    const items = $('table.lift_table tr:has(td.lift_name)')
      .toArray()
      .map((el): SourceItem => {
        const name = clean($(el).children('td.lift_name').text());
        const text = clean($(el).children('td').eq(1).text());
        return { kind: 'lift', source_name: NAMES[name] ?? name, ...readState(text, today), raw_status: text };
      });
    if (!items.some((i) => i.basis === 'the list is for another day')) withStates(items, 'seasidevalley: lifts');
    // A plan made the evening before names its day, so it's still right the next morning.
    const changed = changedAt(raw.official)?.slice(0, 10);
    return items.flatMap((i) => (/\d月\d+日/.test(i.raw_status ?? '') ? [i] : onlyFromToday([i], changed, today)));
  },
};

export default adapter;
