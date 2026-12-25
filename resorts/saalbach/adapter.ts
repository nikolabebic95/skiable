import type { Hours, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTime, parseTimeRange } from '../../scripts/lib/hours.ts';
import { collectItems, isNonSki, mapStatus, rawStatus, readFeed, type IntermapsItem } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) that also powers the official live page
// https://www.saalbach.com/en/live-info/lifts-and-pistes. Its items are read here rather than by the shared parser:
// lift titles are split into code and name ("B1 12er KOGEL I"), run titles are mostly just the number ("30"), and the
// feed carries the lifts' hours.
//
// Lift hours: popup.info "opening-hours-from"/"-to" when present, else the winter part of the free-text
// searchdesc ("Operating hours winter: 08.30 am - 04.15 pm, 04.15 pm last ascent ... summer: ...").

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
  if (!title || isNonSki(it, NON_SKI)) return undefined;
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
  if (isNonSki(it, NON_SKI)) return undefined;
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
  parse: (raw, config) =>
    collectItems(readFeed(raw, 'intermaps', config.id), config.id, (it, kind) => (kind === 'lift' ? parseLift(it) : parseRun(it))),
  sourceChangedAt: (raw, config) => readFeed(raw, 'intermaps', config.id).lastUpdate,
};

export default adapter;
