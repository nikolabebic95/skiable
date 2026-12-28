import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.bardonecchiaski.com/en/live-info/open-lifts (server-rendered). One table.pg-table with a row per
// lift: name, "Open today", "Opening forecasts: <date>", type, length, altitudes, ski area. Lifts only; there are no runs.
//
// Status mapping ("Open today" icon): icon-open.svg -> open, icon-closed.svg -> closed, anything else -> unknown.
// The forecast column has the same icons for a coming day, so it must not be read as today's state.
// The page has no update time. Lifts that aren't running this part of the season are left off the list.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(icon: string): ItemStatus {
  if (icon === 'icon-open.svg') return 'open';
  if (icon === 'icon-closed.svg') return 'closed';
  return 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.lifts) throw new Error('bardonecchia: missing raw response "lifts"');
    const $ = cheerio.load(raw.lifts);
    const rows = $('table.pg-table').first().find('> tbody > tr').toArray();
    const today = $(rows[0]).children('th').toArray().findIndex((th) => /^open today/i.test(clean($(th).text())));
    if (today < 0) throw new Error('bardonecchia: no "Open today" column on the page');

    const items = rows.slice(1).map((tr): SourceItem => {
      const cells = $(tr).children('td');
      const icon = (cells.eq(today).find('img').attr('src') ?? '').split('/').pop()!;
      return {
        kind: 'lift',
        source_name: clean(cells.first().text()),
        status: mapStatus(icon),
        raw_status: icon,
        sector: clean(cells.last().text()),
      };
    }).filter((i) => i.source_name);
    if (!items.length) throw new Error('bardonecchia: no lifts on the page');
    return items;
  },
};

export default adapter;
