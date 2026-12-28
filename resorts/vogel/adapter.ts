import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://vogel.si/trenutne-razmere/ (WordPress "Ninja Tables", server-rendered). Two tables:
//   table.status_naprave (lifts): number | Slovenian name in <strong>, English below | status | hours
//   table.status_proge   (runs):  number | name, some with " / <English>" | status | length
// Status mapping, from the legend above each table: 🟢 odprto -> open, 🔴 zaprto -> closed, anything else -> unknown.
// Run numbers are the row's position: 13 and 14 differ from OpenStreetMap's, see matching.yaml.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(cell: string): ItemStatus {
  const open = cell.includes('🟢');
  const closed = cell.includes('🔴');
  if (open === closed) return 'unknown';
  return open ? 'open' : 'closed';
}

function rows($: cheerio.CheerioAPI, table: string, kind: ItemKind): SourceItem[] {
  return $(`table.${table} tbody tr`).toArray().flatMap((tr, i) => {
    const td = $(tr).find('td');
    const nameCell = td.eq(1);
    const name = clean(kind === 'lift' ? nameCell.find('strong').text() : nameCell.text().replace(/\s*\/.*$/s, ''));
    if (!name) return [];
    const statusCell = td.eq(2);
    // WordPress may turn an emoji into an image with the emoji as its alt text.
    const raw = clean(`${statusCell.text()} ${statusCell.find('img').attr('alt') ?? ''}`);
    const hours = kind === 'lift' ? parseTimeRange(td.eq(3).text()) : undefined;
    return [{
      kind,
      source_name: name,
      ...(kind === 'run' ? { source_id: String(i + 1) } : {}),
      status: mapStatus(raw),
      raw_status: raw,
      ...(hours ? { hours } : {}),
    }];
  });
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.razmere) throw new Error('vogel: missing raw response "razmere"');
    const $ = cheerio.load(raw.razmere);
    const lifts = rows($, 'status_naprave', 'lift');
    const runs = rows($, 'status_proge', 'run');
    if (!lifts.length || !runs.length) {
      throw new Error(`vogel: unrecognised page structure (parsed ${lifts.length} lifts, ${runs.length} runs)`);
    }
    return [...lifts, ...runs];
  },
};

export default adapter;
