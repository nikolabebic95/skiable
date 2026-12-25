import * as cheerio from 'cheerio';
import type { Hours, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDate, parseTimeRange, widest } from '../../scripts/lib/hours.ts';
import { fieldNumber, intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the interactive resort map embedded on gerlitzen.com
// (https://winter.intermaps.com/gerlitzen). It covers the whole Gerlitzen Alpe; its slopes include the numbered ski
// routes 29-33.
//
// Ids: runs start with their piste number ("5a Moserabfahrt"). Lifts carry a letter in `number`
// (A Kanzelbahn ... R); A-M are the same as the OSM `ref`s. A few magic carpets have no letter.
//
// Hours (optional second source "hours"): the opening-hours page lists the six main lifts ("Kanzelbahn I Annenheim
// 7:55-16:30 Uhr") and the season ("Daily ski operation from 28 November 2026 to 4 April 2027"). Its lift names
// differ a little from the feed's ("A Kanzelbahn I"), so they are matched word by word.

const LIFT_LETTER = /^[A-Z]$/;

/** Lift rows of https://www.gerlitzen.com/en/gerlitzen-alpe-ski-resort/opening-hours: div.contents > name, "7:55-16:30 Uhr".
 *  The ticket-office rows that follow start with a till number ("1 -4", "5 & 8") and are skipped. */
function liftHours(html: string): [string, Hours][] {
  const $ = cheerio.load(html);
  const out: [string, Hours][] = [];
  $('div.contents').each((_, el) => {
    const cells = $(el).children('div').toArray().map((d) => $(d).text().replace(/\s+/g, ' ').trim());
    const h = parseTimeRange(cells[1]);
    if (cells[0] && h && !/^\d/.test(cells[0])) out.push([cells[0], h]);
  });
  return out;
}

/** "Daily ski operation from 28 November 2026 to 4 April 2027." */
function season(html: string): { from: string; to: string } | undefined {
  const m = /Daily ski operation from (\d{1,2} \w+ \d{4}) to (\d{1,2} \w+ \d{4})/.exec(html);
  const from = m && parseDate(m[1]);
  const to = m && parseDate(m[2]);
  return from && to ? { from, to } : undefined;
}

const adapter: StatusAdapter = {
  ...intermapsAdapter({
    liftNumber: (_title, it) => {
      const letter = fieldNumber(it);
      return LIFT_LETTER.test(letter) ? letter : undefined;
    },
    liftHours,
  }),
  hours(raw, _config) {
    if (!raw.hours) return [];
    const h = widest(liftHours(raw.hours).map(([, x]) => x));
    const s = season(raw.hours);
    // Only within the published season; outside it the lifts' hours mean nothing for today.
    return h && s ? [{ ...h, ...s }] : [];
  },
};

export default adapter;
