import { load } from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, withStates } from '../_shared/japanese-pages.ts';

// Source: https://www.konjiamresort.co.kr/ski/slopeOpenClose.dev (Korean): a table with a row per slope and its state by
// day, in the evening and late at night, and one with a column per lift. The daytime state is read. No date.

const STATES: Record<string, ItemStatus> = { Open: 'open', Close: 'closed' };
const state = (text: string) => ({ status: STATES[clean(text)] ?? ('unknown' as const), raw_status: clean(text) });
/** The names in English, as on the resort's lift map. */
const ENGLISH: Record<string, string> = { 그램: 'gram', 익시오: 'ixi O', 씽큐: 'ThinQ', 홈봇: 'HOM-BOT' };
/** "씽큐 1 (구 제타)" -> "ThinQ 1", without the name it had before the sponsors */
const name = (text: string) =>
  clean(clean(text).replace(/\(구 .*\)$/, '')).replace(/^\S+/, (word) => ENGLISH[word] ?? word);

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('konjiam: missing "official" response');
    // Old names and rows are left in comments, which cheerio skips.
    const $ = load(raw.official);
    const [slopes, lifts] = $('table.chart-a1').toArray();
    const runItems = $(slopes)
      .find('tr:has(.td-slope)')
      .toArray()
      .map((el): SourceItem => ({ kind: 'run', source_name: name($(el).find('.td-slope').text()), ...state($(el).children('td').eq(2).text()) }));
    const names = $(lifts).find('th.td-lift').toArray();
    const states = $(lifts).find('tbody td').toArray();
    if (names.length !== states.length) throw new Error(`konjiam: ${names.length} lifts but ${states.length} states`);
    const liftItems = names.map((el, i): SourceItem => ({ kind: 'lift', source_name: name($(el).text()), ...state($(states[i]).text()) }));
    return [...withStates(liftItems, 'konjiam: lifts'), ...withStates(runItems, 'konjiam: slopes')];
  },
};

export default adapter;
