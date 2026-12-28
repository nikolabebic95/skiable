import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { withRecentYear } from '../_shared/yearless.ts';

// Source: the page that bearvalley.com/lift-and-trail-status shows in a frame, by Cal Pass. A table of lifts (name, state,
// hours) and one of trails (name, state, grooming, snowmaking). Its "Scheduled" is amber: not open yet.

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  Open: { status: 'open' },
  Closed: { status: 'closed' },
  Scheduled: { status: 'closed', basis: 'planned to open' },
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('bearvalley: missing "official" response');
    const $ = cheerio.load(raw.official);
    const rows = (section: string, kind: SourceItem['kind']) =>
      $(`${section} tbody tr.row`).get().map((row): SourceItem => {
        const cells = $(row).children('td').get().map((td) => clean($(td).text()));
        const state = STATES[cells[1]] ?? { status: 'unknown' };
        const hours = kind === 'lift' ? parseTimeRange(cells[2]) : undefined;
        const groomed = kind === 'run' && state.status === 'open' && cells[2] === 'Groomed';
        return { kind, source_name: cells[0], ...state, ...(groomed ? { basis: 'groomed' } : {}), raw_status: cells[1], ...(hours && { hours }) };
      });
    const lifts = rows('.sec-lifts', 'lift');
    const runs = rows('.sec-trails', 'run');
    if (!lifts.length || !runs.length) throw new Error(`bearvalley: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    return [...lifts, ...runs];
  },

  sourceChangedAt(raw) {
    return withRecentYear(cheerio.load(raw.official ?? '')('footer').text());
  },
};

export default adapter;
