import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the Intermaps JSON feed behind Obertauern's interactive ski map (https://winter.intermaps.com/obertauern).
// Shape (abridged):
//   { lifts:  [{ id: "L_98779", number: null, status, popup: { title: "1 Zehnerkar", subtitle: "Mono-cable gondola" } }],
//     slopes: [{ id: "R_98800", number: "1a", status, popup: { title: "1a Zehnerkar", subtitle: "Slopes, Easy" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` are read; `routes` (toboggan runs, hiking, cross-country) and `pois` are ignored.
//
// Ids: lifts and slopes both start their title with the official number ("1 Zehnerkar", "14d Gamsleiten 1"). A few
// slopes come in several segments with the same title (e.g. "3e Plattenkar" twice); they become one item, open when
// any segment is open. "Nachtskibetrieb Donnerstag" (Thursday night skiing) is a slope entry without a number that
// overlays existing runs; it's an operating schedule, not a run of its own, so it's dropped.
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

const NUMBER = /^(\d{1,3}[a-z]?)(?:\s+|$)/i;
const NON_SKI =
  /toboggan|rodel|sledding|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun park|snow ?park|night ski/i;
const RANK: Record<ItemStatus, number> = { open: 2, closed: 1, unknown: 0 };

function parseItem(it: IntermapsItem, kind: 'run' | 'lift'): SourceItem | undefined {
  const title = it.popup?.title?.replace(/\s+/g, ' ').trim();
  if (!title) return undefined;
  if (NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const raw = it.status ?? it.popup?.status ?? undefined;
  const id = NUMBER.exec(title)?.[1];
  return {
    kind,
    source_name: title,
    ...(id ? { source_id: id } : {}),
    status: mapStatus(raw),
    raw_status: raw,
  };
}

function mergeSegments(items: SourceItem[]): SourceItem[] {
  const byTitle = new Map<string, SourceItem>();
  for (const it of items) {
    const prev = byTitle.get(it.source_name);
    if (!prev || RANK[it.status] > RANK[prev.status]) byTitle.set(it.source_name, it);
  }
  return [...byTitle.values()];
}

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.intermaps;
    if (!body) throw new Error('obertauern: missing "intermaps" response');
    let data: IntermapsData;
    try {
      data = JSON.parse(body) as IntermapsData;
    } catch (e) {
      throw new Error(`obertauern: intermaps response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
      throw new Error('obertauern: intermaps JSON has no "lifts"/"slopes" arrays; feed format changed?');
    }
    const lifts = mergeSegments(data.lifts.map((it) => parseItem(it, 'lift')).filter((x): x is SourceItem => !!x));
    const runs = mergeSegments(data.slopes.map((it) => parseItem(it, 'run')).filter((x): x is SourceItem => !!x));
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`obertauern: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
