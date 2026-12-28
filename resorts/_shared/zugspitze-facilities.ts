import * as cheerio from 'cheerio';
import type { Hours, ItemStatus } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// https://zugspitze.de/en/Service-information/Facilities: today's state of everything Bayerische Zugspitzbahn runs, used
// by garmisch and zugspitze (one request per run for both). Server-rendered lists, each in a .status-group whose heading
// has an id ("garmisch-classic-lifts", "zugspitze-slopes", ...):
//   li.status-list__row: .status-list__dot--open or --closed, .status-list__name, and when open often .status-list__time
//   ("open, 08:45 a.m. – 4:00 p.m."; for the trains the route instead).
// The page doesn't say when it was updated, so the states come from the Intermaps feeds, which do.

export interface Facility {
  name: string;
  status: ItemStatus;
  hours?: Hours;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export function facilities(html: string, headingId: string): Facility[] {
  const $ = cheerio.load(html);
  return $(`#${headingId}`).closest('.status-group').find('.status-list__row').toArray().map((li) => {
    const row = $(li);
    const has = (state: string) => row.find(`.status-list__dot--${state}`).length > 0;
    const hours = parseTimeRange(clean(row.find('.status-list__time').text()));
    return {
      name: clean(row.find('.status-list__name').text()),
      status: has('open') ? 'open' : has('closed') ? 'closed' : 'unknown',
      ...(hours ? { hours } : {}),
    };
  });
}

export function facilityHours(html: string, headingId: string, rename = (name: string) => name): [string, Hours][] {
  return facilities(html, headingId).flatMap(({ name, hours }): [string, Hours][] => (hours ? [[rename(name), hours]] : []));
}
