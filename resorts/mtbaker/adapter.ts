import * as cheerio from 'cheerio';
import type { HoursPeriod, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDate, parseTimeRange, widest } from '../../scripts/lib/hours.ts';

// Source: https://www.mtbaker.us/snow-report/, "Anticipated Operations For Friday, December 25, 2026": two tables with
// the state and hours of chairs 1 to 8 and the handle tows (HM = Heather Meadows, WS = White Salmon). It's the resort's
// plan for that day, written in the morning, so every state says so in its basis. The page lists no runs.

const TOWS: Record<string, string> = { HM: 'Heather Meadows handle tow', WS: 'White Salmon handle tow' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function load(raw: RawResponses): cheerio.CheerioAPI {
  if (!raw.official) throw new Error('mtbaker: missing "official" response');
  return cheerio.load(raw.official);
}

/** The day the plan is for: as written ("December 25") and as YYYY-MM-DD. */
function planDay($: cheerio.CheerioAPI): { text: string; date: string } {
  const text = clean($('.conditions-update_ops_show_date').first().text());
  const m = /^([a-z]+) (\d{1,2}), (\d{4})$/i.exec(text);
  const date = m && parseDate(`${m[2]} ${m[1]} ${m[3]}`);
  if (!date) throw new Error(`mtbaker: unexpected date "${text}"`);
  return { text: `${m[1]} ${m[2]}`, date };
}

function readStatus(classes: string): ItemStatus {
  if (/\bstatus-open\b/.test(classes)) return 'open';
  if (/\bstatus-closed\b/.test(classes)) return 'closed';
  return 'unknown';
}

function lifts($: cheerio.CheerioAPI): SourceItem[] {
  const day = planDay($).text;
  const items: SourceItem[] = [];
  $('.table-lifts tr:has(td)').each((_, tr) => {
    const chair = clean($(tr).find('.chair-num').text());
    const tow = clean($(tr).find('.tow-num').text());
    if (!chair && !tow) return; // the Feature Zone, a terrain park
    const icon = $(tr).find('.lift-status .status-icon');
    const hours = parseTimeRange($(tr).find('td.hours').text());
    items.push({
      kind: 'lift',
      source_name: chair ? `Chair ${chair}` : (TOWS[tow] ?? `Handle tow ${tow}`),
      status: readStatus(icon.attr('class') ?? ''),
      basis: `the resort's plan for ${day}`,
      raw_status: clean(icon.text()),
      ...(hours ? { hours } : {}),
    });
  });
  if (!items.length) throw new Error('mtbaker: no lifts on the page');
  return items;
}

const adapter: StatusAdapter = {
  parse: (raw) => lifts(load(raw)),

  /** The plan holds until the evening of its day; until the next one is up, the status is as old as that. */
  updatedAt: (raw) => new Date(`${planDay(load(raw)).date}T23:59:00-07:00`),

  hours(raw): HoursPeriod[] {
    const $ = load(raw);
    const { date } = planDay($);
    const hours = widest(lifts($).filter((l) => l.source_name.startsWith('Chair')).map((l) => l.hours));
    return hours ? [{ ...hours, from: date, to: date }] : [];
  },
};

export default adapter;
