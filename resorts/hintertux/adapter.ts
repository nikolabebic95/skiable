import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the Intermaps JSON feed behind the Hintertux Glacier interactive map
// (https://winter.intermaps.com/hintertuxer_gletscher). It covers the glacier only; Rastkogel, Eggalm and
// Penken are in the separate Ski- & Gletscherwelt Zillertal 3000 map. Shape (abridged):
//   { lifts:  [{ id: "L_74805", number: null, status, popup: { title: "8er Sommerberg", subtitle: "Mono-cable gondola" } }],
//     slopes: [{ id: "R_74820", number: null, status, popup: { title: "2 Spannagelabfahrt", subtitle: "Slopes, Intermediate" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` (pistes and ski routes) are read; `routes` (fun park, winter hiking,
// cross-country trails) and `pois` are ignored.
//
// Ids: runs start with their piste number ("11a Kaserereck"; some are just the number, e.g. "14").
// Lifts have no number; a leading number in a lift name is its seat count ("10 EUB Gefrorene Wand"),
// so lifts get no source_id.
//
// Status mapping (Intermaps codes, case-insensitive):
//   open                                          -> open
//   closed, in_preparation, out_of_order, ...     -> closed (anything matching /clos|prep|out_of/)
//   unknown, missing or any other code            -> unknown

interface IntermapsItem {
  id?: string;
  status?: string;
  subtitle?: string;
  popup?: { title?: string; subtitle?: string; status?: string };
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
const NON_SKI = /toboggan|rodel|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun park/i;

function parseItem(it: IntermapsItem, kind: 'run' | 'lift'): SourceItem | undefined {
  const title = it.popup?.title?.replace(/\s+/g, ' ').trim();
  if (!title) return undefined;
  if (NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const raw = it.status ?? it.popup?.status ?? undefined;
  const id = kind === 'run' ? RUN_NUMBER.exec(title)?.[1] : undefined;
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
    if (!body) throw new Error('hintertux: missing "intermaps" response');
    let data: IntermapsData;
    try {
      data = JSON.parse(body) as IntermapsData;
    } catch (e) {
      throw new Error(`hintertux: intermaps response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
      throw new Error('hintertux: intermaps JSON has no "lifts"/"slopes" arrays; feed format changed?');
    }
    const lifts = data.lifts.map((it) => parseItem(it, 'lift')).filter((x): x is SourceItem => !!x);
    const runs = data.slopes.map((it) => parseItem(it, 'run')).filter((x): x is SourceItem => !!x);
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`hintertux: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
