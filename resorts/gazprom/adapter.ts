import * as cheerio from 'cheerio';
import type { Hours, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Sources: https://polyanaski.ru/ski-resort/ropeways/ and /ski-resort/track/, one row per lift or run with a mark that is on
// ("checked") when it's open. The lifts page has a table for skiers and then one for people on foot; only the first is used.

const SECTORS: Record<string, string> = { Лаура: 'Laura', Альпика: 'Alpika' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** "08:30-16:30<br>18:00-23:15": the day, then the evening session. */
function hoursOf(text: string): Hours | undefined {
  const ranges = [...text.matchAll(/(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/g)].filter(([, from, to]) => from < to);
  if (!ranges.length) return undefined;
  const [day, evening] = ranges;
  if (!evening) return { opens: day[1], closes: day[2] };
  return { opens: day[1], closes: evening[2], note: `closed ${day[2]}–${evening[1]}` };
}

function item(kind: SourceItem['kind'], name: string, mark: string, hours: Hours | undefined): SourceItem {
  const classes = mark.split(/\s+/);
  const state = classes.find((c) => c === 'checked' || c === 'unchecked');
  return {
    kind,
    source_name: name,
    status: state === 'checked' ? 'open' : state === 'unchecked' ? 'closed' : 'unknown',
    raw_status: state ?? mark,
    ...(hours ? { hours } : {}),
  };
}

function lifts(html: string): SourceItem[] {
  const $ = cheerio.load(html);
  const out: SourceItem[] = [];
  $('#skp').nextAll('.zip').first().find('tr').each((_, row) => {
    const name = clean($(row).find('.zip__road span').first().text());
    if (!name) return;
    const [up, down] = $(row).find('.zip__info').map((_, cell) => $(cell).text()).get().map(hoursOf);
    const closes = up && down && down.closes > up.closes ? down.closes : up?.closes;
    const hours = up && { ...up, closes: closes!, ...(closes !== up.closes ? { last_ascent: up.closes } : {}) };
    out.push(item('lift', name, $(row).find('.roads__checkbox').attr('class') ?? '', hours));
  });
  return out;
}

function runs(html: string): SourceItem[] {
  const $ = cheerio.load(html);
  return $('.roads__list .roads__table-row').get().flatMap((row) => {
    const number = $(row).find('.roads__name-count');
    const name = clean(number.text());
    if (!name) return [];
    const sector = clean(number.next().text());
    const run = item('run', name, $(row).find('.roads__checkbox').attr('class') ?? '', hoursOf($(row).find('.roads__table-time').text()));
    return [{ ...run, ...(sector ? { sector: SECTORS[sector] ?? sector } : {}) }];
  });
}

const adapter: StatusAdapter = {
  parse(raw: RawResponses) {
    const items = [];
    for (const [key, read] of [['lifts', lifts], ['trails', runs]] as const) {
      if (!raw[key]) throw new Error(`gazprom: missing "${key}" response`);
      const found = read(raw[key]);
      if (!found.some((i) => i.status !== 'unknown')) throw new Error(`gazprom: no ${key} with a state on the page`);
      items.push(...found);
    }
    return items;
  },
};

export default adapter;
