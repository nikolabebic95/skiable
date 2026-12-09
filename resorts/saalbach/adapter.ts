import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTime, parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: the Intermaps JSON feed that also powers the official live page
// https://www.saalbach.com/en/live-info/lifts-and-pistes. Shape (abridged):
//   { lifts: [{ status, popup: { title: "B1 12er KOGEL I", subtitle, status } }],
//     slopes: [{ status, popup: { title: "30", number, subtitle: "Slopes, Easy" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` are read; `routes` (winter hiking, toboggan, cross-country)
// and `pois` (huts, rinks, ...) are ignored.
//
// Status mapping (Intermaps codes, case-insensitive):
//   open                                   -> open
//   closed, in_preparation, preparation,
//   prepared_later, out_of_order, ...      -> closed (anything matching /clos|prep|out_of/)
//   unknown, missing or any other code     -> unknown
//
// Lift hours: popup.info "opening-hours-from"/"-to" when present, else the winter part of the free-text
// searchdesc ("Operating hours winter: 08.30 am - 04.15 pm, 04.15 pm last ascent ... summer: ...").

interface IntermapsPopup {
  'lynx-type'?: string;
  title?: string;
  number?: string | null;
  subtitle?: string;
  status?: string;
  info?: { 'opening-hours-from'?: string; 'opening-hours-to'?: string };
  searchdesc?: string;
}

interface IntermapsItem {
  id?: string;
  number?: string | null;
  status?: string;
  subtitle?: string;
  searchdesc?: string;
  popup?: IntermapsPopup;
}

interface IntermapsData {
  lifts?: IntermapsItem[];
  slopes?: IntermapsItem[];
}

export function mapStatus(raw: string | undefined): ItemStatus {
  const s = (raw ?? '').trim().toLowerCase();
  if (s === 'open') return 'open';
  if (/clos|prep|out_of/.test(s)) return 'closed';
  return 'unknown';
}

const NON_SKI = /toboggan|sledding|rodel|cross-country|langlauf|hiking|winterwander|\bice\b|eislauf/i;
const RUN_NUMBER = /^\d{1,3}[a-z]?$/i;
const LIFT_CODE = /^([A-Z]\d{1,2}[a-z]?)\s+(.+)$/;

// Lift letter groups of the Skicircus lift numbering, by the village they belong to
// (checked against OpenStreetMap lift refs/positions). The Schattberg group "A" is split:
// A1/A2/A5/A6 start in Saalbach, the rest are on the Hinterglemm side.
const LIFT_SECTORS: Record<string, string> = {
  A: 'Hinterglemm', B: 'Hinterglemm', C: 'Hinterglemm', D: 'Hinterglemm',
  E: 'Fieberbrunn', F: 'Fieberbrunn',
  G: 'Saalbach', H: 'Saalbach', I: 'Saalbach',
  L: 'Leogang',
};
const SAALBACH_A_LIFTS = new Set(['A1', 'A2', 'A5', 'A6']);

function liftSector(code: string | undefined, name: string): string | undefined {
  if (code) {
    if (SAALBACH_A_LIFTS.has(code)) return 'Saalbach';
    return LIFT_SECTORS[code[0]];
  }
  if (/zellamseexpress/i.test(name)) return 'Viehhofen';
  return undefined;
}

// Run number ranges of the Skicircus piste map (checked against OSM piste refs/positions):
//   1-7 Saalbach (Schattberg Ost), 8-15 and 30-89 Hinterglemm, 101-125 Fieberbrunn,
//   145-169 Saalbach (Bernkogel, Kohlmais, Schönleiten), 200-222 Leogang.
function runSector(num: string | undefined): string | undefined {
  if (!num) return undefined;
  const n = parseInt(num, 10);
  if (n >= 1 && n <= 7) return 'Saalbach';
  if ((n >= 8 && n <= 15) || (n >= 30 && n <= 89)) return 'Hinterglemm';
  if (n >= 101 && n <= 125) return 'Fieberbrunn';
  if (n >= 145 && n <= 169) return 'Saalbach';
  if (n >= 200 && n <= 229) return 'Leogang';
  return undefined;
}

function rawStatus(it: IntermapsItem): string | undefined {
  return it.status ?? it.popup?.status ?? undefined;
}

const TIME_TEXT = String.raw`\d{1,2}[.:]\d{2}(?:\s*[ap]\.?\s?m\.?)?`;
const WINTER = /winter\s*:?\s*(.*?)(?=operat\w*\s+hours\s+summer|summer|$)/is;
const LAST_ASCENT = new RegExp(`(${TIME_TEXT})\\s*last ascent|last ascent\\s*:?\\s*(${TIME_TEXT})`, 'i');

/** Structured popup.info hours when present, else the winter part of the free-text description
 *  ("Operating hours winter: 08.30 am - 04.15 pm, 04.15 pm last ascent ... Operating hours summer: ..."). */
function liftHours(it: IntermapsItem): Hours | undefined {
  const info = it.popup?.info;
  const structured = parseTimeRange(`${info?.['opening-hours-from'] ?? ''} - ${info?.['opening-hours-to'] ?? ''}`);
  const winter = WINTER.exec(it.searchdesc ?? it.popup?.searchdesc ?? '')?.[1];
  const hours = structured ?? parseTimeRange(winter);
  if (!hours) return undefined;
  const la = winter ? LAST_ASCENT.exec(winter) : null;
  const lastAscent = la ? parseTime(la[1] ?? la[2]) : undefined;
  return lastAscent && lastAscent >= hours.opens && lastAscent <= hours.closes ? { ...hours, last_ascent: lastAscent } : hours;
}

function parseLift(it: IntermapsItem): SourceItem | undefined {
  const title = it.popup?.title?.trim();
  if (!title || NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const m = LIFT_CODE.exec(title);
  const code = m?.[1];
  const name = (m?.[2] ?? title).trim();
  const raw = rawStatus(it);
  const hours = liftHours(it);
  return {
    kind: 'lift',
    source_name: name,
    ...(code ? { source_id: code } : {}),
    status: mapStatus(raw),
    raw_status: raw,
    ...(liftSector(code, name) ? { sector: liftSector(code, name) } : {}),
    ...(hours ? { hours } : {}),
  };
}

function parseRun(it: IntermapsItem): SourceItem | undefined {
  const title = it.popup?.title?.trim();
  if (!title) return undefined;
  if (it.popup?.['lynx-type'] && it.popup['lynx-type'] !== 'slope') return undefined;
  if (NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const candidates = [it.popup?.number, it.number, title].map((s) => s?.trim());
  // OSM refs have no leading zeros (the feed has e.g. "01").
  const num = candidates.find((s): s is string => !!s && RUN_NUMBER.test(s))?.replace(/^0+(?=\d)/, '');
  const raw = rawStatus(it);
  const sector = runSector(num);
  return {
    kind: 'run',
    source_name: title,
    ...(num ? { source_id: num } : {}),
    status: mapStatus(raw),
    raw_status: raw,
    ...(sector ? { sector } : {}),
  };
}

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.intermaps;
    if (!body) throw new Error('saalbach: missing "intermaps" response');
    let data: IntermapsData;
    try {
      data = JSON.parse(body) as IntermapsData;
    } catch (e) {
      throw new Error(`saalbach: intermaps response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
      throw new Error('saalbach: intermaps JSON has no "lifts"/"slopes" arrays; feed format changed?');
    }
    const lifts = data.lifts.map(parseLift).filter((x): x is SourceItem => !!x);
    const runs = data.slopes.map(parseRun).filter((x): x is SourceItem => !!x);
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`saalbach: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
