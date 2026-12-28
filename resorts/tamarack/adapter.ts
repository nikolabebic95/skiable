import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://tamarackidaho.com/the-mountain/snow-report. A table of lifts with their hours, and a table of trails
// under each of three tabs: downhill, nordic and terrain parks. Only the downhill trails are read; they are the ones in
// the resort's "Runs Open" count. The uphill route has a table of its own and is left out too.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: Record<string, string>): string {
  if (!raw.official) throw new Error('tamarack: missing "official" response');
  return raw.official;
}

function readStatus(state: string): ItemStatus {
  const s = state.toLowerCase();
  return s === 'open' || s === 'closed' ? s : 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = cheerio.load(page(raw));
    const items: SourceItem[] = [];
    $('table.sr-table--lifts').filter((_, t) => clean($(t).find('thead th').first().text()) === 'Lifts').find('tbody tr').each((_, tr) => {
      const state = clean($(tr).find('td[data-label="Status"]').text());
      const hours = parseTimeRange($(tr).find('td[data-label="Operating Hours"]').text());
      items.push({ kind: 'lift', source_name: clean($(tr).find('th').text()), status: readStatus(state), raw_status: state, ...(hours ? { hours } : {}) });
    });
    $('#sr-panel-downhill tbody tr').each((_, tr) => {
      const state = clean($(tr).find('td[data-label="Status"]').text());
      items.push({ kind: 'run', source_name: clean($(tr).find('.sr-trail__name').text()), status: readStatus(state), raw_status: state });
    });
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`tamarack: no ${kind}s on the page`);
    }
    return items;
  },

  /** The later of the lifts' and the trails' "Last update: 2026/12/25 08:59". */
  sourceChangedAt(raw) {
    const times = [...page(raw).matchAll(/Last update: (\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2})/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}T${m[4]}:00`);
    return times.sort().at(-1);
  },
};

export default adapter;
