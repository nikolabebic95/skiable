import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the Intermaps JSON feed behind Sölden's interactive ski map
// (https://winter.intermaps.com/soelden). It covers Gaislachkogl, Giggijoch and the Rettenbach and
// Tiefenbach glaciers. Shape (abridged):
//   { lifts:  [{ id: "L_69378", status, popup: { number: "C30", title: "10EUB Giggijoch", subtitle: "Mono-cable gondola" } }],
//     slopes: [{ id: "R_69461", status, popup: { number: "1", title: "Piste Nr. 1", subtitle: "Slopes, Intermediate" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` (pistes and the numbered ski routes) are read; `routes` (winter hiking,
// the Gaislachkogl toboggan run) and `pois` (huts, webcams, ...) are ignored.
//
// Lift numbers (A10, C30, E66, ...) are the same as the OSM `ref`s. Piste numbers come from the title
// ("Piste Nr. 22a") and `popup.number`; they disagree on two pistes (title "Piste Nr. 22a" / number "22",
// title "Piste Nr. 19" / number "19a"), so when one extends the other the more specific one wins.
//
// Status mapping (Intermaps codes, case-insensitive):
//   open                                          -> open
//   closed, in_preparation, out_of_order, ...     -> closed (anything matching /clos|prep|out_of/)
//   unknown, missing or any other code            -> unknown
//
// Lift sector: the feed has none; the first letter of the lift number follows soelden.com's own
// grouping on its live status page: A/B Gaislachkogl (incl. village lifts), C/D Giggijoch, E Glacier.

interface IntermapsItem {
  id?: string;
  number?: string | null;
  status?: string;
  subtitle?: string;
  popup?: { title?: string; number?: string | null; subtitle?: string; status?: string };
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

const RUN_NUMBER = /^\d{1,3}[a-z]?$/i;
const TITLE_NUMBER = /\bNr\.\s*(\d{1,3}[a-z]?)$/i;
const LIFT_NUMBER = /^[A-Z]\d{2}$/;
const LIFT_SECTORS: Record<string, string> = { A: 'Gaislachkogl', B: 'Gaislachkogl', C: 'Giggijoch', D: 'Giggijoch', E: 'Glacier' };
const NON_SKI = /toboggan|rodel|sledding|coaster|cross-country|loipe|hiking|winterwander|touring|fun park|snow ?park/i;

function runNumber(title: string, number: string | undefined): string | undefined {
  const fromTitle = TITLE_NUMBER.exec(title)?.[1];
  const fromNumber = number && RUN_NUMBER.test(number) ? number : undefined;
  if (fromTitle && fromNumber) return fromNumber.length > fromTitle.length && fromNumber.startsWith(fromTitle) ? fromNumber : fromTitle;
  return fromTitle ?? fromNumber;
}

function parseItem(it: IntermapsItem, kind: 'run' | 'lift'): SourceItem | undefined {
  const title = it.popup?.title?.replace(/\s+/g, ' ').trim();
  if (!title) return undefined;
  if (NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const raw = it.status ?? it.popup?.status ?? undefined;
  const number = (it.popup?.number ?? it.number ?? '').trim() || undefined;
  let id: string | undefined;
  let sector: string | undefined;
  if (kind === 'run') {
    id = runNumber(title, number);
  } else {
    id = number && LIFT_NUMBER.test(number) ? number : undefined;
    sector = id ? LIFT_SECTORS[id[0]] : undefined;
  }
  return {
    kind,
    source_name: title,
    ...(id ? { source_id: id } : {}),
    status: mapStatus(raw),
    raw_status: raw,
    ...(sector ? { sector } : {}),
  };
}

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.intermaps;
    if (!body) throw new Error('soelden: missing "intermaps" response');
    let data: IntermapsData;
    try {
      data = JSON.parse(body) as IntermapsData;
    } catch (e) {
      throw new Error(`soelden: intermaps response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
      throw new Error('soelden: intermaps JSON has no "lifts"/"slopes" arrays; feed format changed?');
    }
    const lifts = data.lifts.map((it) => parseItem(it, 'lift')).filter((x): x is SourceItem => !!x);
    const runs = data.slopes.map((it) => parseItem(it, 'run')).filter((x): x is SourceItem => !!x);
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`soelden: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
