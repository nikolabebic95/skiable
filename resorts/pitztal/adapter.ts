import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the official status page of Pitztaler Gletscherbahn (server-rendered HTML),
// https://www.pitztaler-gletscher.at/en/status. It covers the Pitztal Glacier and Rifflsee; Hochzeiger isn't on it.
// Two tables, each row's name prefixed with its area ("GLE || " glacier, "RIFF || " Rifflsee):
//   #liftStatus   -> lifts: name cell (td.hideOnMobile, e.g. "GLE || Gletscherexpress"), working hours, status dot, type icon
//   #pistenStatus -> runs:  number cell ("20", "1a"; "FAM"/"FUN" for the two fun slopes), name ("GLE || 20 Mittagskogel"),
//                    status dot, difficulty
// Lifts have no numbers on the page. The "FUN" row (Ibex Slope, a fun slope) is skipped; "Family Cross" is kept
// (the page lists it as an ordinary easy slope and OSM maps it as a piste) but has no number.
//
// Status mapping (classes of div.tableDot; the page's CSS only styles these two: green and red):
//   tableDot          -> open
//   tableDot closed   -> closed
//   any other class   -> unknown

const SECTORS: Record<string, string> = { GLE: 'Pitztal Glacier', RIFF: 'Rifflsee' };
const PREFIX = /^([A-Z]+)\s*\|\|\s*(.+)$/;
const RUN_NUMBER = /^\d{1,3}[a-z]?$/i;
const FUN_CODES = new Set(['FUN']);
const NON_SKI = /toboggan|rodel|coaster|loipe|cross.country|hiking|winterwander|skitour|fun ?park|snowpark|funslope/i;

function clean(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function mapStatus(classes: string[]): ItemStatus {
  if (classes.length === 0) return 'open';
  if (classes.length === 1 && classes[0] === 'closed') return 'closed';
  return 'unknown';
}

function splitPrefix(label: string): { sector?: string; name: string } {
  const m = PREFIX.exec(label);
  if (!m) return { name: label };
  return { sector: SECTORS[m[1]] ?? m[1], name: clean(m[2]) };
}

function parseTable($: cheerio.CheerioAPI, tableId: string, kind: ItemKind): SourceItem[] {
  const table = $(`#${tableId} table`).first();
  if (!table.length) throw new Error(`pitztal: no table in #${tableId}; page structure changed?`);
  const items: SourceItem[] = [];
  table.find('tbody tr').each((_, tr) => {
    const $tr = $(tr);
    const dot = $tr.find('td.status div.tableDot').first();
    if (!dot.length) return;
    const classes = (dot.attr('class') ?? '').split(/\s+/).filter((c) => c && c !== 'tableDot');
    const hours = clean($tr.find('td.workingPeriod').first().text());
    let label: string;
    let id: string | undefined;
    if (kind === 'lift') {
      label = clean($tr.find('td.hideOnMobile').first().text());
    } else {
      const code = clean($tr.children('td').first().text());
      if (FUN_CODES.has(code.toUpperCase())) return;
      label = hours; // the slope table reuses the td.workingPeriod class for the name column
      if (RUN_NUMBER.test(code)) id = code;
    }
    const { sector, name } = splitPrefix(label);
    if (!name || NON_SKI.test(name)) return;
    items.push({
      kind,
      source_name: name,
      ...(id ? { source_id: id } : {}),
      status: mapStatus(classes),
      raw_status: [classes.join(' ') || 'open', kind === 'lift' ? hours : ''].filter(Boolean).join('; '),
      ...(sector ? { sector } : {}),
    });
  });
  return items;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.official;
    if (!body) throw new Error('pitztal: missing "official" response');
    const $ = cheerio.load(body);
    const lifts = parseTable($, 'liftStatus', 'lift');
    const runs = parseTable($, 'pistenStatus', 'run');
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`pitztal: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
