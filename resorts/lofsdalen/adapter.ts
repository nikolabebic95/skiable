import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://www.lofsdalen.com/sv/webbkamera-pist. Lifts are rows of "name | hours | state", slopes rows of
// "4. Snutten | state". Tables inside .d-none are hidden from visitors and out of date, so they're skipped.
// The states are typed by hand:
//   "Öppet", "Öppen", also with a remark -> open
//   empty                                -> closed (that's how the resort leaves what isn't open)
//   "Stängd …", "Arbete pågår" (work in progress) -> closed
//   anything else                         -> unknown
// The page doesn't say when it was updated. Its Last-Modified can be when the page was cached, so that isn't used.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(text: string): ItemStatus {
  if (/^öpp(et|en|na)(?![a-zåäö])/i.test(text)) return 'open';
  return !text || /^(stäng|arbet)/i.test(text) ? 'closed' : 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('lofsdalen: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const tr of $('table tr').toArray()) {
      if ($(tr).closest('.d-none').length) continue;
      const cells = $(tr).find('td').toArray().map((td) => clean($(td).text()));
      const slope = /^(\d+)\.\s*(.+)$/.exec(cells[0] ?? '');
      if (slope && cells.length === 2) {
        items.push({ kind: 'run', source_id: slope[1], source_name: slope[2], status: mapStatus(cells[1]), raw_status: cells[1] });
      } else if (cells.length === 3 && parseTimeRange(cells[1])) {
        items.push({ kind: 'lift', source_name: cells[0], status: mapStatus(cells[2]), raw_status: cells[2], hours: parseTimeRange(cells[1]) });
      }
    }
    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (!lifts || !runs) throw new Error(`lofsdalen: unrecognised page structure (parsed ${lifts} lifts, ${runs} runs)`);
    return items;
  },
};

export default adapter;
