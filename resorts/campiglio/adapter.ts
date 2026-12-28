import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://www.ski.it/en/info-live/lift-status and .../slopes (server-rendered). Each page has one table per area
// (Madonna di Campiglio, Pinzolo, Folgarida Marilleva; the tabs only hide them). A row is tr.tr-data: number, type,
// name, td.td-state, then for lifts the hours ("08:30 - 16:10"). A tr.tr-note below a row holds a remark and no state.
//
// Status mapping (text of td.td-state): Open -> open, Closed -> closed, anything else -> unknown.
//
// The number is the one on the piste map and in OpenStreetMap, so it is the source_id, except where two different rows
// have the same number (lift 63, run 100). The page doesn't say when it was updated.

const STATUS: Record<string, ItemStatus> = { Open: 'open', Closed: 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function rows(html: string | undefined, key: string, kind: ItemKind): SourceItem[] {
  if (!html) throw new Error(`campiglio: missing raw response "${key}"`);
  const $ = cheerio.load(html);
  const items = $('.locality-button').toArray().flatMap((tab) =>
    $(`.container[data-locality="${$(tab).attr('data-locality')}"] tr.tr-data`).toArray().map((tr): SourceItem => {
      const cells = $(tr).children('td').toArray().map((td) => clean($(td).text()));
      const raw_status = clean($(tr).children('td.td-state').text());
      const hours = kind === 'lift' ? parseTimeRange(cells[4]) : undefined;
      return {
        kind,
        source_name: cells[2],
        ...(cells[0] ? { source_id: cells[0] } : {}),
        status: STATUS[raw_status] ?? 'unknown',
        raw_status,
        sector: clean($(tab).text()),
        ...(hours ? { hours } : {}),
      };
    }));
  if (!items.length || items.some((i) => !i.source_name)) throw new Error(`campiglio: unrecognised structure of "${key}"`);
  return items;
}

/** The gondola between Campiglio and Pinzolo (72) is in both areas' tables, with different names and hours. */
function mergeSharedGondola(lifts: SourceItem[]): SourceItem[] {
  const [first, ...others] = lifts.filter((l) => l.source_id === '72');
  if (!others.length) return lifts;
  const { hours: _hours, ...merged } = first;
  if (others.some((o) => o.status !== first.status)) merged.status = 'unknown';
  return lifts.filter((l) => !others.includes(l)).map((l) => (l === first ? merged : l));
}

function dropRepeatedNumbers(items: SourceItem[]): SourceItem[] {
  return items.map(({ source_id, ...item }) =>
    source_id && items.filter((i) => i.source_id === source_id).length === 1 ? { ...item, source_id } : item);
}

const adapter: StatusAdapter = {
  parse(raw) {
    return [
      ...dropRepeatedNumbers(mergeSharedGondola(rows(raw.lifts, 'lifts', 'lift'))),
      ...dropRepeatedNumbers(rows(raw.slopes, 'slopes', 'run')),
    ];
  },
};

export default adapter;
