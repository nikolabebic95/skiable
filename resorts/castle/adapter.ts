import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.skicastle.ca/snowreport/. One table of lifts (table.cml-lifts: type, name, status, message) and one
// of trails per zone (table.cml-trails: difficulty, name, status, grooming), only the first of them shown. The status is an
// icon with the state as its alt text. The legend also has Expected, On Hold (icon "Stopped") and Delayed: not running
// now, so closed, with the state as the basis.

type Reading = { status: ItemStatus; basis?: string };

const STATES: Record<string, Reading> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  expected: { status: 'closed', basis: 'expected to open' },
  stopped: { status: 'closed', basis: 'on hold' },
  'on hold': { status: 'closed', basis: 'on hold' },
  delayed: { status: 'closed', basis: 'delayed' },
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: Record<string, string>): string {
  if (!raw.official) throw new Error('castle: missing "official" response');
  return raw.official;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = cheerio.load(page(raw));
    const zones = new Map($('#cml-zone option').get().map((o) => [$(o).attr('value'), clean($(o).text())]));
    const read = (kind: SourceItem['kind'], table: string) =>
      $(`${table} tbody tr`).get().map((tr): SourceItem => {
        const cells = $(tr).children('td');
        const state = clean(cells.eq(2).find('img').attr('alt') ?? cells.eq(2).text());
        const sector = zones.get($(tr).closest('.cml-zone-list').attr('id'));
        return {
          kind,
          source_name: clean(cells.eq(1).text()),
          ...(STATES[state.toLowerCase()] ?? { status: 'unknown' }),
          raw_status: state,
          ...(sector ? { sector } : {}),
        };
      });
    const lifts = read('lift', 'table.cml-lifts');
    const runs = read('run', 'table.cml-trails');
    if (!lifts.length || !runs.length) throw new Error(`castle: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    return [...lifts, ...runs];
  },

  /** "Last updated: 2026-12-25 - 07:13 MT", under the snow figures; the lifts and trails have no time of their own. */
  sourceChangedAt(raw) {
    const m = /Last updated:\s*(\d{4}-\d{2}-\d{2})\s*-\s*(\d{2}:\d{2})\s*MT/.exec(page(raw));
    return m ? `${m[1]}T${m[2]}:00` : undefined;
  },
};

export default adapter;
