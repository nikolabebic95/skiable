import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the official status pages on nassfeld.at (server-rendered HTML):
//   lifts:  https://www.nassfeld.at/en/Winter-World/Sun-Ski-World/Skigebiet-Nassfeld/Anlagen
//   slopes: https://www.nassfeld.at/en/Winter-World/Sun-Ski-World/Skigebiet-Nassfeld/Pisten
// Each page has an "Open ..." tab and an "All ..." tab (section#allLift / section#allSlopes); only the "All" tab
// is read. Its first table lists the lifts or slopes, row cells:
//   type icon (lifts) or difficulty dot (slopes) | No. | name | length | span.status.status-open|closed | webcam
// The second table ("Infrastructures": fun parks, race/speed tracks, cross-country trails, toboggan runs) is ignored.
// The lift list also has "Weissensee Bergbahn", a separate ski area ~25 km away, which is skipped.
//
// Ids: the "No." cell is the official lift or piste number and matches the OSM ref for almost every item.
// Slopes without one ("Kuhalm-Abfahrt (52)") fall back to the number in brackets in the name, unless another
// slope already uses that number ("Übungsgelände Tröpolach (81)" vs "80 Carnia-Abschnitt 2", numbered 81).
//
// Status mapping (span.status classes):
//   status-open    -> open
//   status-closed  -> closed
//   anything else  -> unknown

const NUMBER = /^\d{1,3}[a-z]?$/i;
const BRACKET_NUMBER = /\((\d{1,3}[a-z]?)\)\s*$/i;
const SKIP = /weissensee|toboggan|rodel|loipe|cross.country|hiking|winterwander|fun ?park|snowpark/i;

function clean(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function mapStatus(classes: string[]): { status: ItemStatus; raw: string } {
  const code = classes.find((c) => c.startsWith('status-'))?.slice('status-'.length) ?? '';
  if (code === 'open') return { status: 'open', raw: code };
  if (code === 'closed') return { status: 'closed', raw: code };
  return { status: 'unknown', raw: code || classes.join(' ') };
}

function parseTab(html: string, sectionId: string, kind: ItemKind): SourceItem[] {
  const $ = cheerio.load(html);
  const table = $(`section#${sectionId} table.table-facilities`).first();
  if (!table.length) throw new Error(`nassfeld: no table in section#${sectionId}; page structure changed?`);
  const items: (SourceItem & { idFromName?: boolean })[] = [];
  table.find('tbody tr').each((_, tr) => {
    const cells = $(tr).children('td');
    if (cells.length < 5) return;
    const name = clean(cells.eq(2).text());
    if (!name || SKIP.test(name)) return;
    const statusSpan = cells.eq(4).find('span.status').first();
    if (!statusSpan.length) return;
    const { status, raw } = mapStatus((statusSpan.attr('class') ?? '').split(/\s+/));
    const cellNo = clean(cells.eq(1).text());
    let id = NUMBER.test(cellNo) ? cellNo : undefined;
    let idFromName = false;
    if (!id && kind === 'run') {
      id = BRACKET_NUMBER.exec(name)?.[1];
      idFromName = !!id;
    }
    items.push({ kind, source_name: name, ...(id ? { source_id: id } : {}), status, raw_status: raw, ...(idFromName ? { idFromName } : {}) });
  });
  const fromCells = new Set(items.filter((i) => i.source_id && !i.idFromName).map((i) => i.source_id));
  return items.map(({ idFromName, ...it }) => {
    if (idFromName && fromCells.has(it.source_id)) delete it.source_id;
    return it;
  });
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.lifts) throw new Error('nassfeld: missing "lifts" response');
    if (!raw.slopes) throw new Error('nassfeld: missing "slopes" response');
    const lifts = parseTab(raw.lifts, 'allLift', 'lift');
    const runs = parseTab(raw.slopes, 'allSlopes', 'run');
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`nassfeld: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
