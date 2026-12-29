// Skimore, whose site skimore.no has a status page (key "official") and an opening hours page (key "hours") per resort.
// The status page has a card for the lifts ("Heiser") and one for the runs ("Løyper"):
//   <li class="af-sp__rad is-closed af-sp__ekstra"><span class="af-sp__navn"><i …></i><span>10 Halfpipe</span></span>
//     <span class="af-sp__status"><i></i>Stengt</span></li>
// Rows with af-sp__ekstra are behind "Vis alle" but count like the others. The states stay on in the evening. Nothing says
// when they changed: "Oppdatert …" on that page is about something else.
//
// Runs in Oslo start with their number. It stays in the name instead of becoming the id: OpenStreetMap still has other,
// older numbers there, so matching by number would link the wrong runs.
import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { HoursPeriod, ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const STATES: Record<string, ItemStatus> = { Åpen: 'open', Stengt: 'closed' };
const CARDS = [
  ['Heiser', 'lift'],
  ['Løyper', 'run'],
] as const;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export function skimoreAdapter(): StatusAdapter {
  return {
    parse(raw: RawResponses, config: ResortConfig): SourceItem[] {
      if (!raw.official) throw new Error(`${config.id}: missing raw response "official"`);
      const $ = cheerio.load(raw.official);
      return CARDS.flatMap(([title, kind]) => {
        const card = $('[data-sp-gruppe]').filter((_, el) => clean($(el).find('.af-sp__kort-head > b').text()) === title);
        const rows = card.find('.af-sp__rad').toArray().map((el): SourceItem => {
          const label = clean($(el).find('.af-sp__navn > span').text());
          const state = clean($(el).find('.af-sp__status').text());
          if (!label) throw new Error(`${config.id}: a row without a name in "${title}"`);
          return { kind, source_name: label, status: STATES[state] ?? 'unknown', raw_status: state };
        });
        if (!rows.some((i) => i.status !== 'unknown')) throw new Error(`${config.id}: no rows with a known state in "${title}"`);
        return rows;
      });
    },

    /** The page has a card for each of the next days; only today's is taken: "I dag", "28. des", "09.00–17.00". */
    hours(raw: RawResponses, _config: ResortConfig, today?: string): HoursPeriod[] {
      if (!raw.hours || !today) return [];
      const card = cheerio.load(raw.hours)('.af-at__k.is-idag');
      const [, day, month] = /(\d{1,2})\. ([a-z]{3})/.exec(card.find('.af-at__k-dag small').text()) ?? [];
      const date = `${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${day?.padStart(2, '0')}`;
      const hours = parseTimeRange(card.find('.af-at__k-tid').text());
      return hours && today.endsWith(date) ? [{ from: today, to: today, ...hours }] : [];
    },
  };
}
