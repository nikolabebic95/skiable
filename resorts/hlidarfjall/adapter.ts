import * as cheerio from 'cheerio';
import { parseDate, parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.hlidarfjall.is/is/opnar-lyftur, with a list per kind:
//   <div class="group lifts"><ul><li><img src="/static/fjallid/open.png" alt="Opin" /> Auður</li> …
//   <div class="group ski"> … the runs; also "walk" (cross-country), "cycling" and "jump", left out here.
// The icon's file says open or closed; a second one, tread.png, means groomed.
//
// Only the front page (optional) has a date and today's hours: "Opið í dag: Staðfest" (confirmed) "28.12.2026",
// "kl: 10:00-18:00". Its "Síðast uppfært kl. 11:39" has no date, so when a state changed isn't known.

const GROUPS: [string, ItemKind][] = [['lifts', 'lift'], ['ski', 'run']];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(icon: string): ItemStatus {
  return icon === 'open' || icon === 'closed' ? icon : 'unknown';
}

/** The front page's box for today: the day it was confirmed for, and its text. */
function confirmed(home: string | undefined): { day?: string; text: string } {
  const $ = cheerio.load(home ?? '');
  const text = clean($('.status--updated').filter((_, el) => $(el).text().includes('Staðfest')).parent().text());
  return { day: parseDate(text), text };
}

const adapter = {
  parse(raw) {
    if (!raw.official) throw new Error('hlidarfjall: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items = GROUPS.flatMap(([group, kind]) =>
      $(`.group.${group} li`).toArray().map((li): SourceItem => {
        const icon = /([a-z]+)\.png/.exec($(li).find('img').first().attr('src') ?? '')?.[1] ?? '';
        return { kind, source_name: clean($(li).text()).replace(/ - NÝTT$/, ''), status: mapStatus(icon), raw_status: icon };
      }),
    );
    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (!lifts || !runs) throw new Error(`hlidarfjall: unrecognised page structure (parsed ${lifts} lifts, ${runs} runs)`);
    return items;
  },

  hours(raw) {
    const { day, text } = confirmed(raw.home);
    const hours = parseTimeRange(text);
    return day && hours ? [{ ...hours, from: day, to: day }] : [];
  },
} satisfies StatusAdapter;

export default adapter;
