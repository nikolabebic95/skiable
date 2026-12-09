import * as cheerio from 'cheerio';
import type { HoursPeriod, ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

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
//
// Hours: per lift from td.workingPeriod ("08.40 - 16.20 UHR"); per area from the page's schema.org JSON-LD
// (SkiResort.openingHoursSpecification, "Pitztaler Gletscher Wintersaison 2026/27" 2026-09-26..2027-05-02 08:40-16:20).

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
    const liftHours = kind === 'lift' ? parseTimeRange(hours) : undefined;
    items.push({
      kind,
      source_name: name,
      ...(id ? { source_id: id } : {}),
      status: mapStatus(classes),
      raw_status: [classes.join(' ') || 'open', kind === 'lift' ? hours : ''].filter(Boolean).join('; '),
      ...(sector ? { sector } : {}),
      ...(liftHours ? { hours: liftHours } : {}),
    });
  });
  return items;
}

interface OpeningHoursSpecification {
  name?: string;
  validFrom?: string;
  validThrough?: string;
  opens?: string;
  closes?: string;
}

/** The page's schema.org SkiResort openingHoursSpecification, winter seasons only (summer ones overlap them). */
function seasonHours(html: string): HoursPeriod[] {
  const $ = cheerio.load(html);
  const out: HoursPeriod[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    let json: { '@graph'?: unknown[] };
    try {
      json = JSON.parse($(el).text());
    } catch {
      return;
    }
    for (const node of (json['@graph'] ?? [json]) as { openingHoursSpecification?: OpeningHoursSpecification[] }[]) {
      for (const s of node.openingHoursSpecification ?? []) {
        if (!/winter/i.test(s.name ?? '')) continue;
        const h = parseTimeRange(`${s.opens} - ${s.closes}`);
        if (!h) continue;
        const sector = /rifflsee/i.test(s.name!) ? 'Rifflsee' : /gletscher|glacier/i.test(s.name!) ? 'Pitztal Glacier' : undefined;
        out.push({ ...h, from: s.validFrom, to: s.validThrough, ...(sector ? { sector } : {}) });
      }
    }
  });
  return out;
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
  hours(raw) {
    return raw.official ? seasonHours(raw.official) : [];
  },
};

export default adapter;
