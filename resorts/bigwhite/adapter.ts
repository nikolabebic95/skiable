import * as cheerio from 'cheerio';
import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Sources: the lift status page, a panel per lift with its name, hours and a state as the panel's class, and the grooming
// report, a panel per lift with its runs, each with its state as the title of an icon.

type Reading = { status: ItemStatus; basis?: string };

// slow_zone_icon is Standby in the page's totals, even when the text under the lift says "Open".
const LIFT_STATES: Record<string, Reading> = {
  open_icon: { status: 'open' },
  closed_icon: { status: 'closed' },
  slow_zone_icon: { status: 'closed', basis: 'on standby' },
};
const RUN_STATES: Record<string, Reading> = {
  Open: { status: 'open' },
  'Open and Groomed': { status: 'open', basis: 'groomed' },
  Closed: { status: 'closed' },
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const monthDay = (month: string, day: string) => (MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1) * 100 + Number(day);

/** "Last Updated: December 28th, 2026 9:15 AM MST": really Mountain time, an hour ahead of the resort's clocks. */
function updated(html: string): { iso: string; day: number } | undefined {
  const m = /Last Updated:\s*([A-Z][a-z]+) (\d{1,2})[a-z]{2}, (\d{4}) (\d{1,2}):(\d{2}) ([AP])M M([SD])T/.exec(clean(cheerio.load(html).text()));
  if (!m) return undefined;
  const day = monthDay(m[1], m[2]);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hour = (Number(m[4]) % 12) + (m[6] === 'P' ? 12 : 0);
  return { iso: `${m[3]}-${pad(Math.floor(day / 100))}-${pad(day % 100)}T${pad(hour)}:${m[5]}:00-0${m[7] === 'S' ? 7 : 6}:00`, day };
}

/**
 * "9:15am - 4:00pm" or "December 18th - January 2nd: 9:15am - 8:00pm | Closed 4 PM Dec 24 & 31". Undefined for anything
 * else (the village gondola's hours by weekday), outside the dates and on the days with an exception.
 */
function hoursToday(text: string, today: number | undefined): Hours | undefined {
  const [main, ...exceptions] = text.split('|').map(clean);
  const m = /^(?:([A-Z][a-z]+) (\d{1,2})[a-z]{2} - ([A-Z][a-z]+) (\d{1,2})[a-z]{2}: )?(\d{1,2}:\d{2}[ap]m - \d{1,2}:\d{2}[ap]m)$/.exec(main);
  if (!m) return undefined;
  if ((m[1] || exceptions.length) && today === undefined) return undefined;
  if (m[1]) {
    const from = monthDay(m[1], m[2]);
    const to = monthDay(m[3], m[4]);
    if (from <= to ? today! < from || today! > to : today! < from && today! > to) return undefined;
  }
  for (const e of exceptions) {
    const x = /^Closed .*?\b([A-Z][a-z]{2,}) (\d{1,2}(?: & \d{1,2})*)$/.exec(e);
    if (!x || x[2].split(' & ').some((d) => monthDay(x[1], d) === today)) return undefined;
  }
  return parseTimeRange(m[5]);
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.lifts || !raw.runs) throw new Error('bigwhite: missing "lifts" or "runs" response');
    const today = updated(raw.lifts)?.day;
    const $l = cheerio.load(raw.lifts);
    const lifts = $l('#block-liftstatusblock .row.panel > .columns:has(> strong)').get().map((el): SourceItem => {
      const icon = ($l(el).attr('class') ?? '').split(/\s+/).find((c) => c.endsWith('_icon')) ?? '';
      const hours = hoursToday($l(el).contents().filter((_, n) => n.type === 'text').text().replace(/^\s*-\s*/, ''), today);
      return {
        kind: 'lift',
        source_name: clean($l(el).children('strong').text()),
        ...(LIFT_STATES[icon] ?? { status: 'unknown' }),
        raw_status: `${icon}: ${clean($l(el).children('i').text())}`,
        ...(hours ? { hours } : {}),
      };
    });
    const $r = cheerio.load(raw.runs);
    const runs = $r('.run-line').get().map((el): SourceItem => {
      const state = $r(el).find('.icon').last().find('img').attr('title') ?? '';
      return {
        kind: 'run',
        source_name: clean($r(el).find('.run-name').contents().filter((_, n) => n.type === 'text').text()),
        ...(RUN_STATES[state] ?? { status: 'unknown' }),
        raw_status: state,
        sector: clean($r(el).closest('.panel').children('strong').text()),
      };
    });
    if (!lifts.length || !runs.length) throw new Error(`bigwhite: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    return [...lifts, ...runs];
  },

  /** The older of the two pages' times, so either one getting stuck shows. */
  sourceChangedAt(raw) {
    const times = [raw.lifts, raw.runs].map((html) => updated(html ?? '')?.iso).filter((t) => t !== undefined);
    return times.length === 2 ? times.sort((a, b) => Date.parse(a) - Date.parse(b))[0] : undefined;
  },
};

export default adapter;
