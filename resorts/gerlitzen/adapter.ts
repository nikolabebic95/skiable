import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the Intermaps JSON feed behind the interactive resort map embedded on gerlitzen.com
// (https://winter.intermaps.com/gerlitzen). It covers the whole Gerlitzen Alpe. Shape (abridged):
//   { lifts:  [{ id: "L_42875", number: "A", status, popup: { number: "A", title: "A Kanzelbahn I", subtitle: "Mono-cable gondola" } }],
//     slopes: [{ id: "R_42890", number: null, status, popup: { title: "1 Gipfelabfahrt", subtitle: "Slopes, Intermediate" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` (pistes and the numbered ski routes 29-33) are read; `routes` (cross-country
// trails, winter hiking, ski touring) and `pois` are ignored.
//
// Ids: runs start with their piste number ("5a Moserabfahrt"). Lifts carry a letter in `number`
// (A Kanzelbahn ... R); A-M are the same as the OSM `ref`s. A few magic carpets have no letter.
//
// Status mapping (Intermaps codes, case-insensitive):
//   open                                          -> open
//   closed, in_preparation, out_of_order, ...     -> closed (anything matching /clos|prep|out_of/)
//   unknown, missing or any other code            -> unknown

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

const RUN_NUMBER = /^(\d{1,3}[a-z]?)(?:\s+|$)/i;
const LIFT_NUMBER = /^[A-Z]$/;
const NON_SKI = /toboggan|rodel|sledding|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun park|snow ?park/i;

function parseItem(it: IntermapsItem, kind: 'run' | 'lift'): SourceItem | undefined {
  const title = it.popup?.title?.replace(/\s+/g, ' ').trim();
  if (!title) return undefined;
  if (NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const raw = it.status ?? it.popup?.status ?? undefined;
  let id: string | undefined;
  if (kind === 'run') {
    id = RUN_NUMBER.exec(title)?.[1];
  } else {
    const number = (it.popup?.number ?? it.number ?? '').trim();
    id = LIFT_NUMBER.test(number) ? number : undefined;
  }
  return {
    kind,
    source_name: title,
    ...(id ? { source_id: id } : {}),
    status: mapStatus(raw),
    raw_status: raw,
  };
}

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.intermaps;
    if (!body) throw new Error('gerlitzen: missing "intermaps" response');
    let data: IntermapsData;
    try {
      data = JSON.parse(body) as IntermapsData;
    } catch (e) {
      throw new Error(`gerlitzen: intermaps response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
      throw new Error('gerlitzen: intermaps JSON has no "lifts"/"slopes" arrays; feed format changed?');
    }
    const lifts = data.lifts.map((it) => parseItem(it, 'lift')).filter((x): x is SourceItem => !!x);
    const runs = data.slopes.map((it) => parseItem(it, 'run')).filter((x): x is SourceItem => !!x);
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`gerlitzen: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
