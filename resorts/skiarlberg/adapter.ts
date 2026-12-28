import { load } from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the lift and run tables on skiarlberg.at, each a JSON response { success, html } with one row per item:
//   <td headers="liveInfoTable-name"><b>50 Zammermoos - St. Anton</b></td>
//   <td headers="liveInfoTable-state">open</td>          open | closed | Unknown
//   <td headers="liveInfoTable-uptime">08:30 - 16:00</td>          lifts only
//   <button data-facilities-map-table-link="https://skiarlberg.intermaps.com/skiarlberg?focus=R_41132_group&...">
//
// Ids: runs have the number their name starts with, and lifts none. 103, 226, 274 and 307 are each two runs with
// different statuses or difficulty, so those get the id from their map link too ("226 R_41532").
//
// The lift from Lech to Oberlech runs until 01:00. parseTimeRange doesn't read a range past midnight, so that lift has no
// hours and doesn't stretch the resort's.

/** Rows without a name on the site, by map id; this is what the site's interactive map calls them. */
const NAMELESS: Record<string, string> = { R_41872: '310 Nesslegg - Schröcken' };

const STATUS: Record<string, ItemStatus> = { open: 'open', closed: 'closed' };

function parseTable(body: string | undefined, key: string, kind: ItemKind): SourceItem[] {
  if (!body) throw new Error(`skiarlberg: missing "${key}" response`);
  const { success, html } = JSON.parse(body) as { success?: boolean; html?: string };
  if (!success || !html) throw new Error(`skiarlberg: the ${key} table has no html`);
  const $ = load(html);
  const rows = $('td[headers="liveInfoTable-name"]').toArray().map((td) => {
    const row = $(td).closest('tr');
    const cell = (column: string) => row.find(`td[headers="liveInfoTable-${column}"]`).text().replace(/\s+/g, ' ').trim();
    const mapId = /focus=([LR]_\d+)/.exec(row.find('[data-facilities-map-table-link]').attr('data-facilities-map-table-link') ?? '')?.[1] ?? '';
    const name = cell('name') || NAMELESS[mapId] || mapId;
    const number = kind === 'run' ? /^\d+(?= )/.exec(name)?.[0] : undefined;
    return { mapId, name, number, state: cell('state'), hours: parseTimeRange(cell('uptime')) };
  });
  if (!rows.length) throw new Error(`skiarlberg: no ${key} in the table; page format changed?`);
  return rows.map(({ mapId, name, number, state, hours }) => {
    const repeated = rows.filter((r) => r.number === number).length > 1;
    return {
      kind,
      source_name: name,
      ...(number ? { source_id: repeated ? `${number} ${mapId}` : number } : {}),
      status: STATUS[state.toLowerCase()] ?? 'unknown',
      raw_status: state,
      ...(hours ? { hours } : {}),
    };
  });
}

const adapter: StatusAdapter = {
  parse: (raw) => [...parseTable(raw.runs, 'runs', 'run'), ...parseTable(raw.lifts, 'lifts', 'lift')],
};

export default adapter;
