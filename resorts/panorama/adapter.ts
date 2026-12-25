import * as cheerio from 'cheerio';
import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDate, parseTime, parseTimeRange, widest } from '../../scripts/lib/hours.ts';

// Source: https://www.panoramaresort.com/panorama-today/daily-snow-report. A table of lifts (name, status, comment) and
// one of trails (name, level, status, groomed, comment), with a heading row above each zone. The page's legend:
//   Closed = not expected to open today; On-hold = closed temporarily for assessment
//   Delayed = not open yet, but expected to open today; Race in Progress = closed to the general public
// A lift's comment holds its hours. A trail's comment can say that only part of it is open; the trail is still listed
// as Open, so the comment becomes its basis.

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  Open: { status: 'open' },
  Closed: { status: 'closed' },
  'On-hold': { status: 'closed', basis: 'on hold' },
  Delayed: { status: 'closed', basis: 'opening delayed' },
  'Race in Progress': { status: 'closed', basis: 'closed for a race' },
};
const PARTLY_OPEN = /\bclosed\b|\bopen (above|below)\b/i;
/** Links the village to the slopes and runs until late, so its hours aren't the skiing's. */
const VILLAGE_LIFT = 'Village Gondola';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: Record<string, string>): string {
  if (!raw.official) throw new Error('panorama: missing "official" response');
  return raw.official;
}

/** "10 AM - 5 PM", "10:30 AM - 4:30 PM". None when the comment has different hours for different weekdays. */
function liftHours(comment: string): Hours | undefined {
  const times = comment.replace(/(^|[^:\d])(\d{1,2})(?=\s*[AP]M\b)/gi, '$1$2:00');
  return (times.match(/\d:\d{2}/g) ?? []).length === 2 ? parseTimeRange(times) : undefined;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = cheerio.load(page(raw));
    const items: SourceItem[] = [];
    const rows = (table: string) => $(`${table} tbody tr`).toArray().map((tr) => $(tr).children('td').toArray().map((td) => clean($(td).text())));

    for (const [name, state, comment] of rows('#lifts-info')) {
      if (!name) continue;
      const hours = liftHours(comment ?? '');
      items.push({ kind: 'lift', source_name: name, ...(STATES[state] ?? { status: 'unknown' }), raw_status: state, ...(hours ? { hours } : {}) });
    }
    let sector = '';
    for (const cells of rows('#trails-info')) {
      if (cells.length === 1) {
        sector = cells[0];
        continue;
      }
      const [name, , state, , comment] = cells;
      if (!name) continue;
      const reading = STATES[state] ?? { status: 'unknown' };
      const partly = reading.status === 'open' && PARTLY_OPEN.test(comment ?? '');
      items.push({ kind: 'run', source_name: name, ...reading, raw_status: state, ...(partly ? { basis: comment } : {}), ...(sector ? { sector } : {}) });
    }
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`panorama: no ${kind}s on the page`);
    }
    return items;
  },

  hours(raw, config) {
    const h = widest(adapter.parse(raw, config).filter((i) => i.kind === 'lift' && i.source_name !== VILLAGE_LIFT).map((i) => i.hours));
    return h ? [h] : [];
  },

  /** "Last published 7:18 AM 25 December, 2026", above the lifts. */
  sourceChangedAt(raw) {
    const m = /Last published (\d{1,2}:\d{2} [AP]M) (\d{1,2} [a-z]+),? (\d{4})/i.exec(page(raw));
    const time = m && parseTime(m[1]);
    const date = m && parseDate(`${m[2]} ${m[3]}`);
    return time && date ? `${date}T${time}:00` : undefined;
  },
};

export default adapter;
