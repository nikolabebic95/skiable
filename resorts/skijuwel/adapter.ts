import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: "Open lifts and pistes" on skijuwel.com, one server-rendered table under each h2. Read are "Lifts" and
// "Village lifts" (icon | name, lift code) and "Pistes" (icon | difficulty | name | number or "no number"). Fun parks,
// toboggan runs and cross-country trails are left out.
//
// Status mapping (class of the icon, span.table__status):
//   table__status--open   -> open
//   table__status--closed -> closed
//   anything else         -> unknown
//
// Ids: the lift code (W1, S2, ...) and the piste number. Names repeat (three "Horn Abfahrt"), numbers don't.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readTable($: cheerio.CheerioAPI, heading: string, kind: ItemKind): SourceItem[] {
  const h2 = $('h2').filter((_, el) => clean($(el).text()) === heading);
  const rows = h2.closest('.table--scroll').find('table tbody tr').toArray();
  if (h2.length !== 1 || !rows.length) throw new Error(`skijuwel: no "${heading}" table; page changed?`);
  return rows.map((tr) => {
    const cells = $(tr).children('td');
    const name = cells.eq(kind === 'lift' ? 1 : 2).children('span');
    const source_name = clean(name.eq(0).text());
    if (!source_name) throw new Error(`skijuwel: a "${heading}" row has no name; page changed?`);
    const code = clean(kind === 'lift' ? name.eq(1).text() : cells.eq(3).text());
    const raw_status = /table__status--(\S+)/.exec(cells.eq(0).children('.table__status').attr('class') ?? '')?.[1] ?? '';
    const status: ItemStatus = raw_status === 'open' || raw_status === 'closed' ? raw_status : 'unknown';
    return { kind, source_name, ...(/\d/.test(code) ? { source_id: code } : {}), status, raw_status };
  });
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.status) throw new Error('skijuwel: missing "status" response');
    const $ = cheerio.load(raw.status);
    return [...readTable($, 'Lifts', 'lift'), ...readTable($, 'Village lifts', 'lift'), ...readTable($, 'Pistes', 'run')];
  },
};

export default adapter;
