import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: four list pages on alpecimbra.it (server-rendered), lifts and runs for Folgaria-Fiorentini and for Lavarone.
// A row is div.tr with cells div.td.code, .type, .name, .openclose and .area, each with its value in div.text. The state
// is only an icon, a span.statusicon in the .openclose cell. The area is empty for Lavarone.
//
// Status mapping (class of the icon): opened -> open, closed -> closed, anything else -> unknown.
//
// Folgaria and Lavarone number their lifts and runs separately, and some of Folgaria's numbers are on another run in
// OpenStreetMap, so the numbers aren't used as source_id. The pages don't say when they were updated.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function rows(raw: RawResponses, key: string, kind: ItemKind): SourceItem[] {
  if (!raw[key]) throw new Error(`folgaria: missing raw response "${key}"`);
  const $ = cheerio.load(raw[key]);
  const items = $('div.tr:not(.head)').toArray().map((tr): SourceItem => {
    const text = (cell: string) => clean($(tr).children(`.td.${cell}`).children('.text').text());
    const icon = $(tr).children('.td.openclose').find('.statusicon');
    const status: ItemStatus = icon.hasClass('opened') ? 'open' : icon.hasClass('closed') ? 'closed' : 'unknown';
    return {
      kind,
      source_name: text('name'),
      status,
      raw_status: clean((icon.attr('class') ?? '').replace('statusicon', '')),
      sector: key.endsWith('_lavarone') ? 'Lavarone' : text('area').replace(/^Area /, ''),
    };
  });
  if (!items.length || items.some((i) => !i.source_name)) throw new Error(`folgaria: unrecognised structure of "${key}"`);
  return items;
}

const adapter: StatusAdapter = {
  parse(raw) {
    return [
      ...rows(raw, 'lifts_folgaria', 'lift'),
      ...rows(raw, 'lifts_lavarone', 'lift'),
      ...rows(raw, 'runs_folgaria', 'run'),
      ...rows(raw, 'runs_lavarone', 'run'),
    ];
  },
};

export default adapter;
