import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { withRecentYear } from '../_shared/yearless.ts';

// Source: the conditions page, whose tables are told apart by their first heading.
//   Lifts           name, state, type, hours
//   Terrain Parks   name, state, hours
//   Trail           name, difficulty, grooming, comments: the grooming report, written once in the morning. It has every
//                   trail, and says "Closed" in the comments of the ones that are. The others count as open.
// The terrain parks are in the grooming report too; the state in their own table wins, because it's kept up during the day.

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  Open: { status: 'open' },
  Closed: { status: 'closed' },
  'Closed for the Day': { status: 'closed', basis: 'closed for the day' },
  'Scheduled to Operate': { status: 'closed', basis: 'planned to open' },
  'Waiting for Snow': { status: 'closed', basis: 'waiting for snow' },
  'Wind Hold': { status: 'closed', basis: 'on hold because of wind' },
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readTable($: cheerio.CheerioAPI, heading: string): string[][] {
  const table = $('table').filter((_, t) => clean($(t).find('th').first().text()) === heading);
  return table.find('tbody tr').get().map((row) =>
    $(row).children('td').get().map((td) => {
      // "Heidi's" has where it is in a second div.
      const divs = $(td).children('div');
      return clean((divs.length ? divs.first() : $(td)).text());
    }),
  );
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('timberline: missing "official" response');
    const $ = cheerio.load(raw.official);
    const lifts = readTable($, 'Lifts').map(([name, state, , times]): SourceItem => {
      const hours = parseTimeRange(times);
      return { kind: 'lift', source_name: name, ...(STATES[state] ?? { status: 'unknown' }), raw_status: state, ...(hours && { hours }) };
    });
    const parks = readTable($, 'Terrain Parks').map(([name, state]): SourceItem => ({
      kind: 'run',
      source_name: `${name} Terrain Park`,
      ...(STATES[state] ?? { status: 'unknown' }),
      raw_status: state,
    }));
    const trails = readTable($, 'Trail')
      .filter(([name]) => !parks.some((p) => p.source_name === name))
      .map(([name, , grooming, comment]): SourceItem => {
        const raw_status = [grooming, comment].filter(Boolean).join(', ');
        if (/closed/i.test(comment)) return { kind: 'run', source_name: name, status: 'closed', raw_status };
        return { kind: 'run', source_name: name, status: 'open', ...(grooming === 'AM' && { basis: 'groomed this morning' }), raw_status };
      });
    if (!lifts.length || !trails.length) throw new Error(`timberline: parsed ${lifts.length} lifts and ${trails.length} runs; expected both > 0`);
    return [...lifts, ...parks, ...trails];
  },

  /** When the grooming report was written; the lifts have no time. */
  sourceChangedAt(raw) {
    return withRecentYear(cheerio.load(raw.official ?? '')('.grooming-table__updated').text());
  },
  undatedPart: 'the lifts',
};

export default adapter;
