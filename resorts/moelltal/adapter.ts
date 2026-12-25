import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the two HTML table fragments (Tatry mountain resorts' data-cube API) that the official
// "Open lifts & slopes" page (https://www.moelltaler-gletscher.at/en/gletscher/open-lifts-slopes) loads:
//   lifts -> table#lanovky_table:    rows <tr id="item_1479"> with td.stav img[alt] (status), td.typ img[alt] (lift type,
//                                     in Slovak), td.cislo span (lift letter "A".."I"), td.name ("Mölltaler Gletscher Express")
//   runs  -> table#zjazdovky_table:  rows with td.stav img[alt] (status), td.typ img[alt] (difficulty), td.cislo span
//                                     (piste number "1".."16"), then an unclassed td with the name ("Schareck 1")
// The page covers the glacier only (Ankogel Mallnitz is a separate resort).
//
// Ids: lift letters are the OSM `ref`s of the lifts; piste numbers are the leading numbers OSM uses in run names.
//
// Status mapping (img alt with lang=en; icons prev1 = open, prev2/prev3 = closed):
//   Open                                   -> open
//   Closed, out of operation, preparation  -> closed
//   anything else / missing                -> unknown

const NON_SKI = /toboggan|rodel|sledg|coaster|loipe|cross.country|hiking|winterwander|skitour|fun ?park|snow ?park/i;

function clean(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function mapStatus(raw: string | undefined): ItemStatus {
  const s = (raw ?? '').trim().toLowerCase();
  if (s === 'open') return 'open';
  if (/clos|out of|prep/.test(s)) return 'closed';
  return 'unknown';
}

function parseTable(body: string | undefined, key: string, tableId: string, kind: ItemKind): SourceItem[] {
  if (!body) throw new Error(`moelltal: missing "${key}" response`);
  const $ = cheerio.load(body);
  const table = $(`table#${tableId}`);
  if (!table.length) throw new Error(`moelltal: no table#${tableId} in "${key}" response; format changed?`);
  const items: SourceItem[] = [];
  table.find('tbody tr').each((_, tr) => {
    const $tr = $(tr);
    const raw = $tr.find('td.stav img').attr('alt');
    const type = $tr.find('td.typ img').attr('alt') ?? '';
    const id = clean($tr.find('td.cislo').text());
    const name = clean(kind === 'lift' ? $tr.find('td.name').text() : $tr.find('td.cislo').next('td').text());
    if (!name || NON_SKI.test(`${name} ${type}`)) return;
    items.push({
      kind,
      source_name: name,
      ...(id ? { source_id: id } : {}),
      status: mapStatus(raw),
      raw_status: raw,
    });
  });
  if (items.length === 0) throw new Error(`moelltal: parsed no ${kind}s from "${key}"; expected > 0`);
  return items;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const runs = parseTable(raw.runs, 'runs', 'zjazdovky_table', 'run');
    const lifts = parseTable(raw.lifts, 'lifts', 'lanovky_table', 'lift');
    return [...runs, ...lifts];
  },
  sourceChangedAt(raw) {
    const m = /updated:\s*(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})/i.exec(raw.lifts ?? '');
    if (!m) return undefined;
    const [day, month, year, hour, minute] = m.slice(1).map((s) => s.padStart(2, '0'));
    return `${year}-${month}-${day}T${hour}:${minute}:00`;
  },
};

export default adapter;
