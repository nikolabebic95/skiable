import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://www.skijalistasrbije.rs/sr/prohodnost-staza-i-rad-zicara-stara-planina (UTF-8).
// Same operator and Drupal layout as Kopaonik (logic duplicated from resorts/kopaonik/adapter.ts, which
// exports no helpers): tables headed by <h3> "Instalacije" (lifts), "Ski staze" (runs, piste number in
// "Oznaka") and "Ski putevi" (connecting ski roads, whose numbers repeat run numbers, so they get no source_id).
//
// Status mapping (column "U funkciji" for lifts, "Prohodno" for runs):
//   "Da" (yes) -> open
//   "Ne" (no)  -> closed
//   anything else / empty -> unknown
// Hours: column "Radno vreme" (td.views-field-field-radni-sati, "09:00 do 15:30"), filled only while running.

const LIFT_TYPES = /sed$|^ski lift|gondola|pokretna traka|žičara|kabin/i;
const EXCLUDED_RUNS = /nordijsk|trčanj|sank/i;

const CYR_TO_LAT: Record<string, string> = { а: 'a', б: 'b', в: 'v', ц: 'c', д: 'd', е: 'e', ф: 'f' };

function clean(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function mapStatus(raw: string): ItemStatus {
  const s = raw.toLowerCase();
  if (s === 'da') return 'open';
  if (s === 'ne') return 'closed';
  return 'unknown';
}

/** "7b" -> "7b", "5а" (Cyrillic а) -> "5a". */
function normalizeRunId(raw: string): string | undefined {
  const s = raw
    .toLowerCase()
    .replace(/[а-яё]/g, (c) => CYR_TO_LAT[c] ?? c)
    .replace(/\s+/g, '');
  const m = /^(\d+[a-z]?)/.exec(s);
  return m ? m[1] : undefined;
}

function findTable($: cheerio.CheerioAPI, heading: string) {
  const h3 = $('h3').filter((_, el) => clean($(el).text()).toLowerCase() === heading.toLowerCase()).first();
  if (!h3.length) throw new Error(`staraplanina: section "${heading}" not found`);
  const table = h3.closest('.view').find('table').first();
  if (!table.length) throw new Error(`staraplanina: no table under "${heading}"`);
  return table;
}

function cell(row: { find(selector: string): { text(): string } }, field: string): string {
  return clean(row.find(`td.views-field-${field}`).text());
}

const adapter: StatusAdapter = {
  parse(raw) {
    const html = raw.skijalista;
    if (!html) throw new Error('staraplanina: missing raw response "skijalista"');
    const $ = cheerio.load(html);
    const items: SourceItem[] = [];

    for (const row of findTable($, 'Instalacije').find('tbody tr').toArray().map((el) => $(el))) {
      const name = cell(row, 'title');
      const type = cell(row, 'field-tip-icare');
      if (!name || !LIFT_TYPES.test(type)) continue; // attractions (snow park, tubing, ...) if ever listed
      const rawStatus = cell(row, 'field-u-funkciji');
      const hours = parseTimeRange(cell(row, 'field-radni-sati'));
      items.push({ kind: 'lift', source_name: name, status: mapStatus(rawStatus), raw_status: rawStatus, ...(hours ? { hours } : {}) });
    }

    for (const row of findTable($, 'Ski staze').find('tbody tr').toArray().map((el) => $(el))) {
      const name = cell(row, 'title');
      if (!name || EXCLUDED_RUNS.test(name)) continue;
      const rawStatus = cell(row, 'field-prohodna');
      const item: SourceItem = { kind: 'run', source_name: name, status: mapStatus(rawStatus), raw_status: rawStatus, sector: name };
      const id = normalizeRunId(cell(row, 'field-oznaka'));
      if (id) item.source_id = id;
      const hours = parseTimeRange(cell(row, 'field-radni-sati'));
      if (hours) item.hours = hours;
      items.push(item);
    }

    // The ski roads section is optional so a page without it still parses.
    if ($('h3').filter((_, el) => clean($(el).text()).toLowerCase() === 'ski putevi').length) {
      for (const row of findTable($, 'Ski putevi').find('tbody tr').toArray().map((el) => $(el))) {
        const name = cell(row, 'title');
        if (!name) continue;
        const rawStatus = cell(row, 'field-prohodna');
        items.push({ kind: 'run', source_name: name, status: mapStatus(rawStatus), raw_status: rawStatus, sector: 'Ski putevi' });
      }
    }

    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (lifts === 0 || runs === 0) {
      throw new Error(`staraplanina: unrecognised page structure (parsed ${lifts} lifts, ${runs} runs)`);
    }
    return items;
  },
};

export default adapter;
