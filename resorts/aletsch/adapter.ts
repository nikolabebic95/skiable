import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://www.aletscharena.ch/hier-jetzt/live/statusbericht/statusbericht-winter (server-rendered). One
// .report-connector__tile per item; data-element-type "lifts" and "slopes" are used, the rest are hikes, sledge runs,
// snow parks and restaurants.
//
// Status mapping (data-status): 2 "offen" -> open, 1 "geschlossen", 0 "ausser Betrieb" and 3 "in Vorbereitung" -> closed,
// anything else -> unknown. The operator closes nearly all runs every evening and opens them again in the morning.
//
// data-label is the official number or letter ("12c", "A1") and becomes source_id. A few numbers are used for several
// runs (50 is a red and a blue run); those get the type and length added, so that each can be matched on its own.

const STATUS: Record<string, ItemStatus> = { 2: 'open', 1: 'closed', 0: 'closed', 3: 'closed' };
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function load(raw: Record<string, string>) {
  if (!raw.statusbericht) throw new Error('aletsch: missing raw response "statusbericht"');
  return cheerio.load(raw.statusbericht);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw);
    const tiles = $('.report-connector__tile').toArray().flatMap((el) => {
      const type = $(el).attr('data-element-type');
      if (type !== 'lifts' && type !== 'slopes') return [];
      const name = $(el).find('[itemprop=name]').first();
      return [{
        kind: type === 'lifts' ? 'lift' as const : 'run' as const,
        label: clean(name.attr('data-label') ?? ''),
        title: clean(name.attr('data-title') ?? ''),
        type: $(el).find('.report-connector__tile-title-icon').first().attr('title') ?? '',
        length: clean($(el).find('.report-connector__tile-meta-info-length').first().text()),
        meta: clean($(el).find('.report-connector__tile-meta-info').first().text()),
        state: $(el).attr('data-status') ?? '',
      }];
    });
    const lifts = tiles.filter((t) => t.kind === 'lift').length;
    if (!lifts || lifts === tiles.length || tiles.some((t) => !t.title)) {
      throw new Error(`aletsch: unrecognised page structure (parsed ${lifts} lifts, ${tiles.length - lifts} runs)`);
    }

    return tiles.map((t): SourceItem => {
      const shared = tiles.filter((o) => o.kind === t.kind && o.label === t.label).length > 1;
      const numbered = t.kind === 'run' && t.label ? `${t.label} ${t.title}` : t.title;
      const source_name = t.label && shared ? `${numbered} (${[t.type, t.length].filter(Boolean).join(', ')})` : numbered;
      // The village funicular runs from 6.00 to 22.00 or 23.00 depending on the day, which isn't the ski area's day.
      const hours = t.kind === 'lift' && t.type !== 'Standseilbahn' ? parseTimeRange(t.meta) : undefined;
      return {
        kind: t.kind,
        source_name,
        ...(t.label && !shared ? { source_id: t.label } : {}),
        status: STATUS[t.state] ?? 'unknown',
        raw_status: t.state,
        ...(hours ? { hours } : {}),
      };
    });
  },
  sourceChangedAt(raw) {
    const m = /(\d{1,2})\. ([a-zä]+) (\d{4}), (\d{1,2})\.(\d{2}) Uhr/i.exec(clean(load(raw)('.report-connector__last-update').first().text()));
    const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0;
    const pad = (n: string | number) => String(n).padStart(2, '0');
    return m && month ? `${m[3]}-${pad(month)}-${pad(m[1])}T${pad(m[4])}:${m[5]}:00` : undefined;
  },
};

export default adapter;
