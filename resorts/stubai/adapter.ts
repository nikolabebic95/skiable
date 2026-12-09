import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the Intermaps JSON feed behind the interactive map on stubaier-gletscher.com
// (https://winter.intermaps.com/stubaier_gletscher). It covers only the Stubai Glacier. Shape (abridged):
//   { lifts:  [{ id: "L_40034", status, popup: { title: "Gamsgarten I", subtitle: "Mono-cable gondola" } }],
//     slopes: [{ id: "R_40054", status, popup: { title: "5 Eisjoch", subtitle: "Slopes, Easy" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` (pistes 1-29 and the ski routes 34-40) are read; `routes` (winter hiking,
// cross-country trail, race and speed tracks) and `pois` (huts, snow parks, ...) are ignored.
// Run titles start with the piste number, which is the OSM `ref`; lifts have no numbers.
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

const RUN_NUMBER = /^(\d{1,3}[a-z]?)\s+(?=\S)/i;
const NON_SKI = /toboggan|rodel|cross-country|ski trails|loipe|hiking|winterwander|touring|race track|fun park|snow ?park/i;

function parseItem(it: IntermapsItem, kind: 'run' | 'lift'): SourceItem | undefined {
  const title = it.popup?.title?.replace(/\s+/g, ' ').trim();
  if (!title) return undefined;
  if (NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const raw = it.status ?? it.popup?.status ?? undefined;
  const id = kind === 'run' ? RUN_NUMBER.exec(title)?.[1] : it.number?.trim() || undefined;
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
    if (!body) throw new Error('stubai: missing "intermaps" response');
    let data: IntermapsData;
    try {
      data = JSON.parse(body) as IntermapsData;
    } catch (e) {
      throw new Error(`stubai: intermaps response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
      throw new Error('stubai: intermaps JSON has no "lifts"/"slopes" arrays; feed format changed?');
    }
    const lifts = data.lifts.map((it) => parseItem(it, 'lift')).filter((x): x is SourceItem => !!x);
    const runs = data.slopes.map((it) => parseItem(it, 'run')).filter((x): x is SourceItem => !!x);
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`stubai: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
