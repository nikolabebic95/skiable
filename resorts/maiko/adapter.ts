import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates } from '../_shared/japanese-pages.ts';

// Source: https://www.maiko-resort.com/liftmap.html (Japanese), the live map the resort's own pages link to. It has the day,
// the hours or "運休" of the lifts A to J in that order, without their names, and the courses in red (open) or grey (closed).

const LIFTS = [
  'Maiko Gondola',
  'Okusoechi Quad',
  'Okusoechi Pair',
  'Nagamine No. 2 Quad',
  'Nagamine No. 1 Quad',
  'Shuttle Pair',
  'Maiko Triple',
  'Maiko Center Quad',
  'Maiko No. 2 Pair',
  'Maiko No. 1 Pair',
];

/** English names from OpenStreetMap, which doesn't have the others. */
const ENGLISH: Record<string, string> = {
  グングンコース: 'GunGun Course',
  ゾクゾクコース: 'ZokuZoku Course',
  グイグイコース: 'GuiGui Course',
  スイスイコース: 'SuiSui Course',
  サンサンコース: 'SanSan Course',
  ギンギンコース: 'GinGin Course',
  ガンガンコース: 'GanGan Course',
  ビュンビュンコース: 'ByunByun Course',
};

/** Two courses have this name; the page lists the one of the Okuzoechi area first. */
const TWICE = 'ランランコース';

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('maiko: missing "official" response');
  return load(raw.official);
}

/** "2026年12月29日(火)": the day only. */
function day($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(clean($('.today-maiko').text()));
  return m ? `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}` : undefined;
}

function colourState(style: string | undefined): SourceItem['status'] {
  const [, red, green, blue] = /color:\s*#([\da-f]{2})([\da-f]{2})([\da-f]{2})\b/i.exec(style ?? '') ?? [];
  if (red?.toLowerCase() === 'ff' && green === '00' && blue === '00') return 'open';
  return red && red === green && green === blue && red !== '00' ? 'closed' : 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const times = $('.timetable li').toArray().map((el) => clean($(el).text()));
    if (times.length !== LIFTS.length) throw new Error(`maiko: ${times.length} lifts on the page, not ${LIFTS.length}`);
    const lifts = times.map((text, i): SourceItem => {
      const hours = hoursOf(text);
      return { kind: 'lift', source_name: LIFTS[i]!, status: hours ? 'open' : text === '運休' ? 'closed' : 'unknown', raw_status: text, ...(hours ? { hours } : {}) };
    });

    const rows = $('.area-maiko td, .area-nagamine td').toArray().map((el) => {
      const span = $(el).find('span').filter((_, s) => clean($(s).text()) !== '').first();
      return { name: clean($(el).text()), status: colourState(span.attr('style')) };
    });
    const twins = rows.filter((row) => row.name === TWICE);
    if (twins.length === 2) twins.forEach((row, i) => (row.name = ['奥添地', '長峰'][i]! + TWICE));
    const runs = rows.filter((row) => row.name).map(({ name, status }): SourceItem => ({ kind: 'run', source_name: ENGLISH[name] ?? name, status }));

    return onlyFromToday([...withStates(lifts, 'maiko: lifts'), ...withStates(runs, 'maiko: courses')], day($), today);
  },
};

export default adapter;
