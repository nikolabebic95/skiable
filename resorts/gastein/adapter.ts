import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: "Open Lifts & Slopes" on skigastein.com, one table per area. A row's first cell has the state:
//   <div class="openlifts" title="open"> -> open, "closed" -> closed, anything else -> unknown
// Lift rows (.lifticon) then have "<number> <name>" and the hours; run rows (.slopecat) have the number and the name.
//
// The page also lists Dorfgastein and Großarltal, a separate ski area on the other side of the valley. Its lifts are
// numbered from 35 and its runs have plain or D numbers, while ours are H (Schlossalm), B (Stubnerkogel) and S
// (Sportgastein). The ski routes have plain numbers in both, so ours are picked by name.

const OUR_ROUTES = /^Skiroute (?:\d - Golden|Katstall)/;
const LAST_LIFT = 32;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.status) throw new Error('gastein: missing "status" response');
    const $ = cheerio.load(raw.status);
    const items = new Map<string, SourceItem>();
    $('tr').each((_, tr) => {
      const cells = $(tr).children('td').toArray().map((td) => clean($(td).text()));
      const raw_status = $(tr).find('.openlifts, .closedlifts').attr('title') ?? '';
      const status: ItemStatus = raw_status === 'open' || raw_status === 'closed' ? raw_status : 'unknown';
      let item: SourceItem | undefined;
      if ($(tr).find('.lifticon').length) {
        const [, number, source_name] = /^(?:(\d+) )?(.+)$/.exec(cells[2]) ?? [];
        const hours = status === 'open' ? parseTimeRange(cells[6]) : undefined;
        if (source_name && !(Number(number) > LAST_LIFT)) item = { kind: 'lift', source_name, status, raw_status, ...(hours ? { hours } : {}) };
      } else if ($(tr).find('.slopecat').length) {
        const source_name = cells[3].replace(/^[HBS]\d+[a-z]? /, '');
        if (/^[HBS]\d/.test(cells[2])) item = { kind: 'run', source_id: cells[2], source_name, status, raw_status };
        else if (OUR_ROUTES.test(source_name)) item = { kind: 'run', source_name, status, raw_status };
      }
      // S1b is listed twice.
      if (item) items.set(`${item.kind}:${item.source_id ?? item.source_name}`, item);
    });
    const list = [...items.values()];
    if (!list.some((i) => i.kind === 'lift') || !list.some((i) => i.kind === 'run')) {
      throw new Error('gastein: no lifts or no runs found; page changed?');
    }
    return list;
  },
};

export default adapter;
