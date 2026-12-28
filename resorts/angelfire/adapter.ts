import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.angelfireresort.com/trail-and-lift-status/. One table of lifts and one of trails per difficulty,
// each row a name and "open" or "closed" (then a closing time or the grooming). From about midnight to 5 a.m. local time
// "Pending update" replaces the tables; failing then keeps the last status on the map.

const STATES: Record<string, ItemStatus> = { open: 'open', closed: 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('angelfire: missing "official" response');
    const $ = cheerio.load(raw.official);
    if ($('p.lead').text().includes('Pending update')) throw new Error('angelfire: the resort clears its report overnight and updates it around 5 a.m. local time');
    const read = (kind: SourceItem['kind'], table: string): SourceItem[] => {
      const items = $(`table.${table} tr`)
        .get()
        .map((tr) => ({ name: clean($(tr).children('td').first().text()), state: clean($(tr).find('.status').text()).toLowerCase() }))
        .filter((r) => r.name)
        .map((r) => ({ kind, source_name: r.name, status: STATES[r.state] ?? 'unknown', raw_status: r.state }));
      if (!items.length) throw new Error(`angelfire: no ${kind}s on the page`);
      return items;
    };
    return [...read('run', 'trail-report'), ...read('lift', 'lift-report')];
  },
};

export default adapter;
