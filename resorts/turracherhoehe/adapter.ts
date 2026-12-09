import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the Intermaps JSON feed behind the Turracher Höhe interactive map
// (https://winter.intermaps.com/turracher_hoehe, linked from https://www.turracherhoehe.at). Shape (abridged):
//   { lifts:  [{ id: "L_105410", number: null, status, popup: { title: "Sonnenbahn", subtitle: "2-person chairlift" } }],
//     slopes: [{ id: "R_105418", number: null, status, popup: { title: "1 Kornockabfahrt", subtitle: "Slopes, Easy, Valley run" } }],
//     routes, pois, lookup, lastUpdate }
// Only `lifts` and `slopes` (pistes and ski routes) are read; `routes` (fun slopes, fun park, sledding) and `pois`
// are ignored. From `slopes`, the night-skiing / night-tobogganing entries ("Nachtskilauf", "Nachtrodeln": an
// evening overlay on the Übungswiese slopes, not separate runs) and an unnamed placeholder ("new object by …") are dropped.
//
// Ids: runs start with their piste number ("14 Schafalmabfahrt"); a few connecting pistes have none. The feed
// gives number 6 to two different runs ("6 Übungswiesenabfahrt links" and "6 Schafkopfabfahrt"), so a number
// that appears on more than one run is not used as an id and those runs are keyed by name. Lifts have no numbers.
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
const NON_SKI = /toboggan|rodel|sledding|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun ?park|funslope|night ski/i;
const PLACEHOLDER = /^new object\b/i;

function parseItem(it: IntermapsItem, kind: 'run' | 'lift'): SourceItem | undefined {
  const title = it.popup?.title?.replace(/\s+/g, ' ').trim();
  if (!title || PLACEHOLDER.test(title)) return undefined;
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

function dropDuplicateIds(items: SourceItem[]): SourceItem[] {
  const counts = new Map<string, number>();
  for (const it of items) if (it.source_id) counts.set(it.source_id, (counts.get(it.source_id) ?? 0) + 1);
  return items.map((it) => {
    if (!it.source_id || counts.get(it.source_id) === 1) return it;
    const { source_id: _, ...rest } = it;
    return rest;
  });
}

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.intermaps;
    if (!body) throw new Error('turracherhoehe: missing "intermaps" response');
    let data: IntermapsData;
    try {
      data = JSON.parse(body) as IntermapsData;
    } catch (e) {
      throw new Error(`turracherhoehe: intermaps response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
      throw new Error('turracherhoehe: intermaps JSON has no "lifts"/"slopes" arrays; feed format changed?');
    }
    const lifts = data.lifts.map((it) => parseItem(it, 'lift')).filter((x): x is SourceItem => !!x);
    const runs = dropDuplicateIds(data.slopes.map((it) => parseItem(it, 'run')).filter((x): x is SourceItem => !!x));
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`turracherhoehe: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
