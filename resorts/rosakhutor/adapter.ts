import * as cheerio from 'cheerio';
import { parseTime, widest } from '../../scripts/lib/hours.ts';
import type { Hours, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Sources: https://rosaski.com/skiing/lifts/ and /skiing/trails/. One row per lift or trail, with a coloured icon for its
// state; the page's own legend says what the colours mean. A trail that crosses a middle station has a row per section.

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  green: { status: 'open' },
  yellow: { status: 'closed', basis: 'planned to open' },
  red: { status: 'closed', basis: 'closed at the moment' },
  grey: { status: 'closed' },
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** "Открытие: 08:30 Последний подъем: 16:00 Последний спуск: 16:30" (opening, last ride up, last ride down). Lifts that
 *  also take people on foot list skiers ("Катание") first and then walkers ("Прогулка"). */
function hoursOf(text: string): Hours | undefined {
  const skiing = clean(text).split('Прогулка')[0];
  const time = (label: string) => parseTime(new RegExp(`${label}: (\\d{1,2}:\\d{2})`).exec(skiing)?.[1]);
  const opens = time('Открытие');
  const summit = time('Последний подъем до Пика');
  const village = time('Последний подъем до ГОД');
  const up = village ?? time('Последний подъем');
  const closes = time('Последний спуск') ?? up;
  if (!opens || !up || !closes || opens >= closes) return undefined;
  return { opens, closes, ...(up !== closes ? { last_ascent: up } : {}), ...(village && summit ? { note: `to the summit until ${summit}` } : {}) };
}

function rows(raw: RawResponses, key: 'lifts' | 'trails'): SourceItem[] {
  if (!raw[key]) throw new Error(`rosakhutor: missing "${key}" response`);
  const $ = cheerio.load(raw[key]);
  const items: SourceItem[] = [];
  $(key === 'lifts' ? '.lifts_row:not(.lifts_row--head)' : '.trails_row_content').each((_, row) => {
    const name = clean($(row).find(key === 'lifts' ? '.lifts_title' : '.trails_cell--title').text());
    if (!name) return;
    const colour = /lifts_svg--(\w+)/.exec($(row).find('.lifts_svg').attr('class') ?? '')?.[1] ?? '';
    const hours = key === 'lifts' ? hoursOf($(row).find('.lifts_cell--time').text()) : undefined;
    items.push({
      kind: key === 'lifts' ? 'lift' : 'run',
      source_name: name,
      ...(STATES[colour] ?? { status: 'unknown' }),
      raw_status: colour,
      ...(hours ? { hours } : {}),
    });
  });
  if (!items.some((i) => i.status !== 'unknown')) throw new Error(`rosakhutor: no ${key} with a state on the page`);
  return items;
}

const adapter: StatusAdapter = {
  parse: (raw) => [...rows(raw, 'lifts'), ...rows(raw, 'trails')],

  /** Without Олимпия: it runs into the evening, but only up to the Olympic village. */
  hours(raw) {
    const day = widest(rows(raw, 'lifts').map((i) => (i.hours?.note ? undefined : i.hours)));
    return day ? [day] : [];
  },
};

export default adapter;
