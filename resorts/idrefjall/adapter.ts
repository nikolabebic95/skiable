import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://www.idrefjall.se/en/about-us/information/weather/. Lifts are the rows .skiLift-info ("A - Nord 6:an"
// and hours), slopes the rows .slope-info ("1 - Västbacken"). The state is the class of a row's second cell, slope-open
// or slope-closed. The cross-country tracks are in a table of their own and left out.
// The page doesn't say when it was updated.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(cls: string): ItemStatus {
  if (cls === 'slope-open') return 'open';
  return cls === 'slope-closed' ? 'closed' : 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('idrefjall: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const tr of $('tr.skiLift-info, tr.slope-info').toArray()) {
      const kind = $(tr).hasClass('slope-info') ? 'run' : 'lift';
      const [first, second] = $(tr).find('td').toArray();
      const hours = parseTimeRange($(first).find('.opening-hours').text());
      $(first).find('.opening-hours').remove();
      const m = /^(?:([A-Z]|\d+) ?- ?)?(.+)$/.exec(clean($(first).text()));
      if (!m) continue;
      const cls = clean($(second).attr('class') ?? '');
      items.push({
        kind,
        source_name: m[2].replace(/ \((natural snow slope|extreme|ski cross)\)$/i, ''),
        // The page's lift letters are one off from N on; OpenStreetMap has those of the resort's map. So lifts go by name.
        ...(kind === 'run' && m[1] ? { source_id: m[1] } : {}),
        status: mapStatus(cls),
        raw_status: cls,
        ...(hours ? { hours } : {}),
      });
    }
    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (!lifts || !runs) throw new Error(`idrefjall: unrecognised page structure (parsed ${lifts} lifts, ${runs} runs)`);
    return items;
  },
};

export default adapter;
