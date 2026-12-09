import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the Intermaps JSON feed behind the interactive ski map embedded on badkleinkirchheim.com's
// "Slopes & lifts" page (https://winter.intermaps.com/bad_kleinkirchheim). It covers Bad Kleinkirchheim
// and St. Oswald. Shape (abridged):
//   { lifts:  [{ id: "L_94987", status, popup: { number: "1", title: "1 Kaiserburgbahn I", subtitle: "Mono-cable gondola" } }],
//     slopes: [{ id: "R_94995", status, popup: { number: "14T", title: "14 Thermenabfahrt", subtitle: "Slopes, Intermediate" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` (pistes, numbered ski routes and the unnumbered practice slopes) are read;
// `routes` (Römerloipe cross-country trail, Unterwirthütte toboggan run, speed track) and `pois` are ignored.
//
// Lift and piste numbers are the same as the OSM `ref`s. For pistes the leading number of the title wins
// over `popup.number`, which disagrees twice: "14 Thermenabfahrt" has number "14T" and "16/a Priedröfabfahrt"
// has number "16" (OSM: ref 14, and refs 16 / 16a). Some titles end in " *" (meaning not given in the feed);
// it is dropped from the name.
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

const TITLE_NUMBER = /^(\d{1,2}[a-z]?)(?=[\s/]|$)/i;
const NUMBER = /^\d{1,2}[a-z]?$/i;
const NON_SKI = /toboggan|rodel|sledding|coaster|cross-country|loipe|ski trails|hiking|winterwander|touring|fun park|snow ?park|race track/i;

function parseItem(it: IntermapsItem, kind: 'run' | 'lift'): SourceItem | undefined {
  const title = it.popup?.title?.replace(/\s+/g, ' ').replace(/\s*\*$/, '').trim();
  if (!title) return undefined;
  if (NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const raw = it.status ?? it.popup?.status ?? undefined;
  const number = (it.popup?.number ?? it.number ?? '').trim();
  const id = TITLE_NUMBER.exec(title)?.[1] ?? (NUMBER.test(number) ? number : undefined);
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
    if (!body) throw new Error('badkleinkirchheim: missing "intermaps" response');
    let data: IntermapsData;
    try {
      data = JSON.parse(body) as IntermapsData;
    } catch (e) {
      throw new Error(`badkleinkirchheim: intermaps response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
      throw new Error('badkleinkirchheim: intermaps JSON has no "lifts"/"slopes" arrays; feed format changed?');
    }
    const lifts = data.lifts.map((it) => parseItem(it, 'lift')).filter((x): x is SourceItem => !!x);
    const runs = data.slopes.map((it) => parseItem(it, 'run')).filter((x): x is SourceItem => !!x);
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`badkleinkirchheim: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
