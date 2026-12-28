import * as cheerio from 'cheerio';
import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: the lifts & trail status page. Every lift and trail is an article (node-type-lift, node-type-trail) with its name,
// an icon for its state and, on a lift, its hours. A trail's area is its first cat- class. The page doesn't say when the
// states last changed. A groomed trail has the groomed icon instead of the open one, as the page's legend shows.

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  'icon-open': { status: 'open' },
  'icon-close': { status: 'closed' },
  'icon-tick groomed': { status: 'open', basis: 'groomed' },
  'icon-tick groomed-with-fresh': { status: 'open', basis: 'groomed, with fresh snow on top' },
};

const MONTHS = ['jul', 'aug', 'sep', 'oct', 'nov', 'dec', 'jan', 'feb', 'mar', 'apr', 'may', 'jun'];
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** "February 1" as a number in season order, so that it comes after December's. */
function seasonDay(s: string | undefined): number | undefined {
  const m = /([A-Z][a-z]{2})[a-z]* (\d{1,2})/.exec(s ?? '');
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  return month < 0 ? undefined : month * 100 + Number(m![2]);
}

/** "9:30am to 4:00pm", then maybe a line "9:00am to 4:00pm, starting February 1". */
function liftHours(lines: string[], today: number | undefined): Hours | undefined {
  let hours: Hours | undefined;
  for (const line of lines) {
    const starting = /starting (.+)/.exec(line);
    if (starting) {
      const from = seasonDay(starting[1]);
      if (from === undefined || today === undefined) return undefined;
      if (today < from) continue;
    }
    hours = parseTimeRange(line) ?? hours;
  }
  return hours;
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('sunpeaks: missing "official" response');
    const $ = cheerio.load(raw.official);
    // The link to today's report is the only date on the page.
    const today = seasonDay(/Grooming Report: (.+)/.exec($('a[href*="grooming-report/today"]').text())?.[1]);
    const read = (kind: SourceItem['kind'], selector: string) =>
      $(selector).get().map((el): SourceItem => {
        const icon = clean($(el).find('.status span').attr('class') ?? '');
        const area = /\bcat-([a-z][a-z-]*)/.exec($(el).attr('class') ?? '')?.[1];
        const notes = $(el).find('.notes');
        notes.find('br').replaceWith('|');
        const hours = kind === 'lift' ? liftHours(notes.text().split('|').map(clean), today) : undefined;
        return {
          kind,
          source_name: clean($(el).find('.field--name-title').text()),
          ...(STATES[icon] ?? { status: 'unknown' }),
          raw_status: icon,
          ...(kind === 'run' && area ? { sector: area.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') } : {}),
          ...(hours ? { hours } : {}),
        };
      });
    const lifts = read('lift', 'article.node-type-lift');
    const runs = read('run', 'article.node-type-trail');
    if (!lifts.length || !runs.length) throw new Error(`sunpeaks: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    return [...lifts, ...runs];
  },
};

export default adapter;
