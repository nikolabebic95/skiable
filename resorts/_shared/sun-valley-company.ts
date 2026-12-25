// The mountain report of Sun Valley and Snowbasin (/the-mountain/mountain-report), which share an owner and a page layout.
// Each mountain is a tab, `data-tab="lifts-<mountain>"` and `data-tab="trails-<mountain>"`, with a table per area:
//   lifts:  name | type | status | hours ("9:00 AM – 3:30 PM")
//   trails: difficulty icon and name | status | groomed | snowmaking
// The status is an icon with its words for screen readers ("Lift Open", "Trail Closed"). The icons are those in the
// page's own key: open, closed, hold, delayed, and scheduled (lifts) or expected (trails).
import * as cheerio from 'cheerio';
import type { HoursPeriod, ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

export interface SunValleyCompanyOptions {
  /** The mountain's tab: "bald" for `lifts-bald` and `trails-bald`. */
  mountain: string;
  /** Trail areas to leave out, by their heading. */
  skipAreas?: string[];
}

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  hold: { status: 'closed', basis: 'on hold' },
  delayed: { status: 'closed', basis: 'opening delayed' },
  // Due to open, but the page doesn't say when it was built, so there's no telling whether that time has passed.
  scheduled: { status: 'unknown', basis: 'scheduled, but not reported open yet' },
  expected: { status: 'unknown', basis: 'expected, but not reported open yet' },
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function time24(s: string): string | undefined {
  const m = /^(\d{1,2}):(\d{2}) ([AP])M$/.exec(s);
  return m ? `${String((Number(m[1]) % 12) + (m[3] === 'P' ? 12 : 0)).padStart(2, '0')}:${m[2]}` : undefined;
}

function hoursOf(s: string): { opens: string; closes: string } | undefined {
  const [opens, closes] = s.split(/\s*[–-]\s*/).map(time24);
  return opens && closes ? { opens, closes } : undefined;
}

/** The adapter for a report whose page is the `official` source. */
export function sunValleyCompanyAdapter({ mountain, skipAreas = [] }: SunValleyCompanyOptions) {
  function read(raw: RawResponses, config: ResortConfig) {
    if (!raw.official) throw new Error(`${config.id}: missing "official" response`);
    const $ = cheerio.load(raw.official);
    const rows = (kind: SourceItem['kind']) => {
      const found = $(`.js-mc__tab[data-tab="${kind === 'lift' ? 'lifts' : 'trails'}-${mountain}"] tbody tr`)
        .toArray()
        .map((tr) => {
          const cells = $(tr).children('td');
          const statusCell = cells.eq(kind === 'lift' ? 2 : 1);
          const icon = /mc__icon-([a-z-]+)/.exec(statusCell.find('.mc__icon').attr('class') ?? '')?.[1] ?? '';
          const area = clean($(tr).closest('.js-accordion').find('.accordion__toggle').first().contents().first().text());
          const hours = kind === 'lift' ? hoursOf(clean(cells.eq(3).text())) : undefined;
          const item: SourceItem = {
            kind,
            source_name: clean(cells.eq(0).text()),
            ...(STATES[icon] ?? { status: 'unknown' }),
            raw_status: clean(statusCell.text()) || icon,
            ...(area ? { sector: area } : {}),
            ...(hours ? { hours } : {}),
          };
          return { item, type: kind === 'lift' ? clean(cells.eq(1).text()) : '' };
        })
        .filter(({ item }) => item.source_name && !(kind === 'run' && skipAreas.includes(item.sector ?? '')));
      if (!found.length) throw new Error(`${config.id}: no ${kind}s on the page`);
      return found;
    };
    return { $, rows };
  }

  return {
    parse(raw, config) {
      const { rows } = read(raw, config);
      return [...rows('run'), ...rows('lift')].map((r) => r.item);
    },

    /** For the runs: from the first lift's opening to the last one's closing, without the carpets and tows. */
    hours(raw, config): HoursPeriod[] {
      const hours = read(raw, config)
        .rows('lift')
        .filter(({ item, type }) => item.status !== 'closed' && !/conveyor|rope tow/i.test(type))
        .flatMap(({ item }) => item.hours ?? []);
      if (!hours.length) return [];
      return [{ opens: hours.map((h) => h.opens).sort()[0], closes: hours.map((h) => h.closes).sort().at(-1)! }];
    },

    /**
     * The newest "Last Updated: Dec 25, 5:32 AM MT" on the page. These are the snowfall's and the written report's; the
     * lifts and trails have none. The year is missing, so it comes from the first day of the page's weather forecast.
     */
    sourceChangedAt(raw, config) {
      const { $ } = read(raw, config);
      const day = (month: string, date: string, year: number) => new Date(`${month} ${date}, ${year} UTC`);
      const today = $('.mc-weather .mc__heading')
        .toArray()
        .flatMap((h) => /^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/.exec(clean($(h).text())) ?? [])
        .slice(1, 4);
      if (today.length < 3) return undefined;
      const year = Number(today[2]);
      const now = day(today[0], today[1], year);
      return $('.mc__timestamp')
        .toArray()
        .flatMap((p) => {
          const m = /Last Updated:? ([A-Z][a-z]{2}) (\d{1,2}),? (\d{1,2}:\d{2} [AP]M) MT/.exec(clean($(p).text()));
          if (!m) return [];
          // A report from late December, read in January, is last year's.
          const written = day(m[1], m[2], day(m[1], m[2], year) > now ? year - 1 : year);
          return [`${written.toISOString().slice(0, 10)}T${time24(m[3])}:00`];
        })
        .sort()
        .at(-1);
    },
  } satisfies StatusAdapter;
}
