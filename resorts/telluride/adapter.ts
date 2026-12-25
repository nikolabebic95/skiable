import * as cheerio from 'cheerio';
import { parseTimeRange, widest } from '../../scripts/lib/hours.ts';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://tellurideskiresort.com/snow-report/. One table of lifts with their hours, and one list of trails per
// lift. The state is an icon: "tsr-report-app-icon-open", "-closed" or "-hold"; trails can also have "-groomed" and
// "-hike" (hike-to terrain), which say nothing about being open.

const ICON = 'tsr-report-app-icon-';
const STATES: Record<string, ItemStatus> = { open: 'open', closed: 'closed', hold: 'closed' };
const EXTRAS = new Set(['groomed', 'hike']);

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function parse(raw: Record<string, string>): SourceItem[] {
  if (!raw.official) throw new Error('telluride: missing "official" response');
  const $ = cheerio.load(raw.official);
  const items: SourceItem[] = [];
  const add = (kind: SourceItem['kind'], name: string, icons: string[], more: Partial<SourceItem>) => {
    const states = icons.map((c) => c.replace(ICON, '')).filter((s) => !EXTRAS.has(s));
    const status = states.length === 1 ? (STATES[states[0]] ?? 'unknown') : 'unknown';
    if (name) items.push({ kind, source_name: name, status, raw_status: states.join(' '), ...(states[0] === 'hold' ? { basis: 'on hold' } : {}), ...more });
  };
  const iconsIn = (cell: ReturnType<typeof $>) =>
    cell.find(`[class*="${ICON}"]`).get().flatMap((el) => ($(el).attr('class') ?? '').split(/\s+/).filter((c) => c.startsWith(ICON)));

  $('#tsr-report-app-lift-table tbody tr').each((_, tr) => {
    const td = $(tr).children('td');
    const hours = parseTimeRange(td.eq(3).text());
    add('lift', clean(td.eq(1).text()), iconsIn(td.eq(0)), { sector: clean(td.eq(2).text()), ...(hours ? { hours } : {}) });
  });
  $('.tsr-report-app-trail-list-lift').each((_, group) => {
    const sector = clean($(group).children('h4').text());
    $(group)
      .find('.tsr-report-app-trail-list-trail')
      .each((_, p) => {
        const span = $(p).children('span');
        add('run', clean(span.eq(1).text()), iconsIn(span.eq(2)), { sector });
      });
  });
  for (const kind of ['run', 'lift']) {
    if (!items.some((i) => i.kind === kind)) throw new Error(`telluride: no ${kind}s on the page`);
  }
  return items;
}

const adapter: StatusAdapter = {
  parse,

  /** The ski lifts' hours. The gondola is the public transport between the two towns and runs until midnight. */
  hours(raw) {
    const h = widest(parse(raw).filter((i) => i.kind === 'lift' && !/gondola/i.test(i.source_name)).map((i) => i.hours));
    return h ? [h] : [];
  },
};

export default adapter;
