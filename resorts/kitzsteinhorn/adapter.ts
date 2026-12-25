import * as cheerio from 'cheerio';
import type { Hours, ItemKind } from '../../scripts/lib/types.ts';
import { parseTime, parseTimeRange } from '../../scripts/lib/hours.ts';
import { intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the interactive map on kitzsteinhorn.at
// (https://winter.intermaps.com/kitzsteinhorn). It covers Kitzsteinhorn and Maiskogel; its slopes include the X1-X5
// freeride ski routes.
//
// Sector: the feed has none, so it is derived. Maiskogel runs are numbered 30-49 on the
// official piste map; Maiskogel lifts are recognised by name. The 3K K-onnection
// (Maiskogel -> Langwied) is assigned to Maiskogel, where it starts.
//
// Hours (optional second source "hours"): the server-rendered hours-of-operation page lists each lift's hours
// ("08:15 am - 04:45 pm") and often its last ascent ("last ascent 3:30 p.m."); matched to the feed's lifts by name.

const RUN_NUMBER = /^(X?\d{1,3}[a-z]?)(?:\s+|$)/i;
const MAISKOGEL_LIFT = /maiskogel|maisi|lechnerberg|^almbahn$|3K K-onnection/i;

function sector(kind: ItemKind, number: string | undefined, title: string): string {
  const n = number ? parseInt(number, 10) : NaN;
  const maiskogel = kind === 'run' ? n >= 30 && n <= 49 : MAISKOGEL_LIFT.test(title);
  return maiskogel ? 'Maiskogel' : 'Kitzsteinhorn';
}

/** The lift rows of https://www.kitzsteinhorn.at/en/service/information/hours-of-operation (div#collapse-<area>-lift). */
function liftHours(html: string): [string, Hours][] {
  const $ = cheerio.load(html);
  const out: [string, Hours][] = [];
  $('[id^="collapse-"][id$="-lift"] .live-status__table-body > .live-status__table-row').each((_, row) => {
    const cells = $(row).children('div').toArray().map((d) => $(d).text().replace(/\s+/g, ' ').trim());
    const h = parseTimeRange(cells[4]);
    if (!cells[1] || !h) return;
    // "last ascent 3:30 p.m."; other notes ("open again December 5 as a shuttle ...") are kept as the note.
    const last = /last ascent/i.test(cells[5] ?? '') ? parseTime(cells[5]) : undefined;
    const note = !last && cells[5] ? cells[5] : undefined;
    out.push([cells[1], { ...h, ...(last ? { last_ascent: last } : {}), ...(note ? { note } : {}) }]);
  });
  return out;
}

export default intermapsAdapter({
  runNumber: (title) => RUN_NUMBER.exec(title)?.[1],
  liftNumber: (_title, it) => it.number?.trim(),
  nonSki: /toboggan|rodel|coaster|cross-country|loipe|hiking|winterwander|touring|fun park/i,
  sector,
  liftHours,
});
