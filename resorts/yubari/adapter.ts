import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://suntec.yubari-mountracey.com/weather_traffic_test/ (Japanese), which the resort's own page shows in a
// frame: a table with the lifts, their state and hours, under the time staff last changed it. It has no courses.

const STATES: Record<string, State> = { 運行中: { status: 'open' }, 運休: { status: 'closed' } };

/** English names, from OpenStreetMap. */
const NAMES: Record<string, string> = {
  ビギナーズ4リフト: 'Beginners Lift 4',
  ダンサーズ4リフト: 'Dancers Lift 4',
  シャトル6ゴンドラ: 'Shuttle Gondola 6',
  スウィンガーズ2リフト: 'Swingers Lift 2',
};

function changedAt(html: string | undefined): string | undefined {
  const m = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) 現在/.exec(clean(load(html ?? '')('table.lift-cond caption').text()));
  return m ? `${m[1]}T${m[2]}:00` : undefined;
}

const adapter: StatusAdapter = {
  sourceChangedAt: (raw) => changedAt(raw.official),
  parse(raw, _config, _failed, today) {
    if (!raw.official) throw new Error('yubari: missing "official" response');
    const $ = load(raw.official);
    const items = $('table.lift-cond:has(th:contains("リフト名")) tr:has(td)')
      .toArray()
      .map((el): SourceItem => {
        const [name, state, time] = $(el).children('td').toArray().map((td) => clean($(td).text()));
        const hours = hoursOf(time);
        const text = state.replace(/ /g, ''); // "運 休"
        return { kind: 'lift', source_name: NAMES[name] ?? name, ...(STATES[text] ?? { status: 'unknown' }), raw_status: text, ...(hours ? { hours } : {}) };
      });
    return onlyFromToday(withStates(items, 'yubari: lifts'), changedAt(raw.official)?.slice(0, 10), today);
  },
};

export default adapter;
