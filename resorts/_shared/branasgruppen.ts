// Branäsgruppen, whose sites branas.se and kungsberget.se have the same "Backar och väder" page. Its slopes tables have the
// runs, parks and fun areas, and its lifts table the lifts; "trails", which are cross-country, are left out. A row:
//   <tr data-openess="1"><td><span class="slopes__legend__icon …"><span>16</span></span></td>
//     <td><span class="bold-text">Mattesgapet</span> …</td><td class="slopes-table--description">Nedre delen</td>
//     <td><span class="slopes-status-text">Öppen: 09:00–19:00</span> …</td></tr>
// data-openess is 1 for open, 5 for closed but opening shortly (its text has no span), 9 for closed
// with a day it should open ("Prognos 9 jan"), 10 for closed, and empty for a technical fault, which the site's own counters don't count as open either.
//
// The page doesn't say when its states changed. The hours are the day's, and a lift keeps its state in the evening.
import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function stateOf(openess: string | undefined, text: string): { status: ItemStatus; basis?: string } {
  if (openess === '1') return { status: 'open' };
  if (openess === '10') return { status: 'closed' };
  if (openess === '5') return { status: 'closed', basis: 'opens shortly' };
  if (openess === '9') {
    const day = /^Prognos (.+)$/i.exec(text)?.[1];
    return { status: 'closed', ...(day ? { basis: `expected to open ${day}` } : {}) };
  }
  if (/^Tekniskt fel$/i.test(text)) return { status: 'closed', basis: 'technical fault' };
  return { status: 'unknown' };
}

export function branasgruppenAdapter(): StatusAdapter {
  return {
    parse(raw: RawResponses, config: ResortConfig): SourceItem[] {
      if (!raw.official) throw new Error(`${config.id}: missing raw response "official"`);
      const $ = cheerio.load(raw.official);
      const read = (kind: SourceItem['kind'], tables: string): SourceItem[] =>
        $(tables).find('tr[data-openess]').toArray().map((el) => {
          const row = $(el);
          const name = clean(row.find('.bold-text').first().text());
          const text = clean(row.find('.slopes-status-text').text()) || clean(row.find('td').last().text());
          if (!name || !text) throw new Error(`${config.id}: unrecognised ${kind} row`);
          const state = stateOf(row.attr('data-openess'), text);
          const number = kind === 'run' ? clean(row.find('td').first().find('.slopes__legend__icon > span').first().text()) : '';
          if (kind === 'run' && state.status === 'open' && /^Nedre delen$/i.test(clean(row.find('.slopes-table--description').text()))) {
            state.basis = 'only the lower part is open';
          }
          const hours = state.status === 'open' ? parseTimeRange(text) : undefined;
          return {
            kind,
            source_name: name,
            ...(number ? { source_id: number } : {}),
            ...state,
            raw_status: text,
            ...(hours ? { hours } : {}),
          };
        });
      const lifts = read('lift', '.slopes-table--lifts');
      const runs = read('run', '.slopes-table--slopes, .slopes-table--slopes2, .slopes-table--slopes3');
      for (const [what, items] of [['lifts', lifts], ['runs', runs]] as const) {
        if (!items.some((i) => i.status !== 'unknown')) throw new Error(`${config.id}: no ${what} with a known state`);
      }
      return [...lifts, ...runs];
    },
  };
}
