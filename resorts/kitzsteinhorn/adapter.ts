import * as cheerio from 'cheerio';
import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { hoursLookup, parseTime, parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: the Intermaps JSON feed behind the interactive map on kitzsteinhorn.at
// (https://winter.intermaps.com/kitzsteinhorn). It covers Kitzsteinhorn and Maiskogel. Shape (abridged):
//   { lifts:  [{ id: "L_97432", status, popup: { title: "Panoramabahn", subtitle: "Mono-cable gondola" } }],
//     slopes: [{ id: "R_97448", status, popup: { title: "1 Alpincenterpiste", subtitle: "Slopes, Easy" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` (pistes and the X1-X5 freeride ski routes) are read; `routes`
// (Maisi Flitzer coaster, fun park, winter hiking, ski touring) and `pois` (huts, ...) are ignored.
//
// Status mapping (Intermaps codes, case-insensitive):
//   open                                          -> open
//   closed, in_preparation, out_of_order, ...     -> closed (anything matching /clos|prep|out_of/)
//   unknown, missing or any other code            -> unknown
//
// Sector: the feed has none, so it is derived. Maiskogel runs are numbered 30-49 on the
// official piste map; Maiskogel lifts are recognised by name. The 3K K-onnection
// (Maiskogel -> Langwied) is assigned to Maiskogel, where it starts.
//
// Hours (optional second source "hours"): the server-rendered hours-of-operation page lists each lift's hours
// ("08:15 am - 04:45 pm") and often its last ascent ("last ascent 3:30 p.m."); matched to the feed's lifts by name.

interface IntermapsItem {
  id?: string;
  number?: string | null;
  status?: string;
  subtitle?: string;
  popup?: { 'lynx-type'?: string; title?: string; subtitle?: string; status?: string };
}

interface IntermapsData {
  lifts?: IntermapsItem[];
  slopes?: IntermapsItem[];
}

function mapStatus(raw: string | undefined): ItemStatus {
  const s = (raw ?? '').trim().toLowerCase();
  if (s === 'open') return 'open';
  if (/clos|prep|out_of/.test(s)) return 'closed';
  return 'unknown';
}

const RUN_NUMBER = /^(X?\d{1,3}[a-z]?)(?:\s+|$)/i;
const MAISKOGEL_LIFT = /maiskogel|maisi|lechnerberg|^almbahn$|3K K-onnection/i;
const NON_SKI = /toboggan|rodel|coaster|cross-country|loipe|hiking|winterwander|touring|fun park/i;

function rawStatus(it: IntermapsItem): string | undefined {
  return it.status ?? it.popup?.status ?? undefined;
}

function parseItem(it: IntermapsItem, kind: 'run' | 'lift'): SourceItem | undefined {
  const title = it.popup?.title?.replace(/\s+/g, ' ').trim();
  if (!title) return undefined;
  if (NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const raw = rawStatus(it);
  let id: string | undefined;
  let sector: string;
  if (kind === 'run') {
    id = RUN_NUMBER.exec(title)?.[1];
    const n = id ? parseInt(id, 10) : NaN;
    sector = n >= 30 && n <= 49 ? 'Maiskogel' : 'Kitzsteinhorn';
  } else {
    id = it.number?.trim() || undefined;
    sector = MAISKOGEL_LIFT.test(title) ? 'Maiskogel' : 'Kitzsteinhorn';
  }
  return {
    kind,
    source_name: title,
    ...(id ? { source_id: id } : {}),
    status: mapStatus(raw),
    raw_status: raw,
    sector,
  };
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

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.intermaps;
    if (!body) throw new Error('kitzsteinhorn: missing "intermaps" response');
    let data: IntermapsData;
    try {
      data = JSON.parse(body) as IntermapsData;
    } catch (e) {
      throw new Error(`kitzsteinhorn: intermaps response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
      throw new Error('kitzsteinhorn: intermaps JSON has no "lifts"/"slopes" arrays; feed format changed?');
    }
    const lifts = data.lifts.map((it) => parseItem(it, 'lift')).filter((x): x is SourceItem => !!x);
    const runs = data.slopes.map((it) => parseItem(it, 'run')).filter((x): x is SourceItem => !!x);
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`kitzsteinhorn: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    if (raw.hours) {
      const lookup = hoursLookup(liftHours(raw.hours));
      for (const l of lifts) {
        const h = lookup(l.source_name);
        if (h) l.hours = h;
      }
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
