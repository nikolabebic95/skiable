import { load } from 'cheerio';
import { widest } from '../../scripts/lib/hours.ts';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://hakodate-nanae.jp/gelande/ (Japanese): one table with a part each for facilities, lifts (name, hours,
// state) and courses (letter and name, level, state). Staff update it by hand in the morning, and it keeps the last
// states overnight.

const STATES: Record<string, State> = {
  '○': { status: 'open' },
  '×': { status: 'closed' },
};

/** English names, from the resort's trail map. */
const NAMES: Record<string, string> = {
  小沼コース: 'Konuma',
  ファミリーコース: 'Family',
  大沼コース: 'Onuma',
  からまつコース: 'Karamatsu',
  しらかばコース: 'Shirakaba',
  チャンピオンコース: 'Champion',
  チャレンジコース: 'Challenge',
  とどまつコース: 'Todomatu',
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('hakodatenanae: missing "official" response');
  return load(raw.official);
}

/** "UPDATE:2026/12/2811:00": the date and the time have nothing between them. */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /UPDATE: ?(\d{4})\/(\d{2})\/(\d{2}) ?(\d{1,2}):(\d{2})/.exec(clean($('h3.update').text()));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]!.padStart(2, '0')}:${m[5]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const lifts = new Map<string, SourceItem>();
    const runs: SourceItem[] = [];
    let part = '';
    for (const el of $('table.main tr').toArray()) {
      const heading = clean($(el).children('th.title').text());
      if (heading) part = heading;
      const [title = '', second = '', state = ''] = $(el).children('td').toArray().map((td) => clean($(td).text()));
      if (!title) continue;
      const status = { ...(STATES[state] ?? { status: 'unknown' }), raw_status: state } as const;
      if (part.startsWith('リフト')) {
        // A lift that also runs in the evening has a second row for that: "第1ペアリフト(ナイター)".
        const name = title.replace(/ ?\(ナイター\)$/, '');
        const hours = hoursOf(second);
        const item: SourceItem = { kind: 'lift', source_name: name, ...status, ...(hours ? { hours } : {}) };
        const other = lifts.get(name);
        if (!other || (other.status !== 'open' && item.status === 'open')) lifts.set(name, item);
        else if (item.status === 'open') other.hours = widest([other.hours, hours]);
      } else if (part.startsWith('コース')) {
        const [, letter, name = title] = /^([A-Z]) (.+)$/.exec(title) ?? [];
        runs.push({ kind: 'run', ...(letter ? { source_id: letter } : {}), source_name: NAMES[name] ?? name, ...status });
      }
    }
    const items = [...withStates([...lifts.values()], 'hakodatenanae: lifts'), ...withStates(runs, 'hakodatenanae: courses')];
    return onlyFromToday(items, changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
