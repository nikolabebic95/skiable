import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://pila.it/tempo-reale/apertura-piste-impianti/ (server-rendered). table.cdh-slope-table: name, number, state;
// table.cdh-lift-table: tr.accordion-header with "10 - Leissé" and the state. Both are repeated for phones in
// table.cdh-table-mobile, which isn't read. "Ultimo aggiornamento: 28-12-2026 08:30" (day first, local time).
//
// Status mapping: Aperto -> open; Chiuso, In apertura (opening), Fuori servizio (out of order) -> closed; anything else -> unknown.
// Only the first two have been seen in the tables. The others are from the totals on the same page.
//
// Slope numbers are the ones in OpenStreetMap, so they are the source_id. Links between slopes have a cut-off list of numbers
// instead ("2-3" for "Raccordo n. 2-3-4-5"), which would be read as slope 23, so they go by name. So do the lifts, which have
// no numbers in OpenStreetMap.

const STATUS: Record<string, ItemStatus> = { aperto: 'open', chiuso: 'closed', 'in apertura': 'closed', 'fuori servizio': 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: Record<string, string>) {
  if (!raw.status) throw new Error('pila: missing raw response "status"');
  return cheerio.load(raw.status);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = page(raw);
    const rows = (selector: string) => $(selector).toArray().map((tr) => $(tr).children('td').toArray().map((td) => clean($(td).text())));
    const state = (text = '') => ({ status: STATUS[text.toLowerCase()] ?? ('unknown' as const), raw_status: text });

    const runs = rows('table.cdh-slope-table.cdh-table-desktop > tbody > tr').map(([name, number, status]): SourceItem => ({
      kind: 'run',
      source_name: name,
      ...(/^\d+[a-z]?$/.test(number) ? { source_id: number } : {}),
      ...state(status),
    }));
    const lifts = rows('table.cdh-lift-table.cdh-table-desktop > tbody > tr.accordion-header').map(([name, status]): SourceItem => ({
      kind: 'lift',
      source_name: name.replace(/^\d+ - /, ''),
      ...state(status),
    }));
    if (!runs.length || !lifts.length) throw new Error(`pila: unrecognised structure (parsed ${lifts.length} lifts, ${runs.length} runs)`);
    return [...lifts, ...runs];
  },
  sourceChangedAt(raw) {
    const m = /Ultimo aggiornamento:\s*(\d{2})-(\d{2})-(\d{4}) (\d{2}:\d{2})/.exec(clean(page(raw)('.cdh-timestamp').text()));
    return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:00` : undefined;
  },
};

export default adapter;
