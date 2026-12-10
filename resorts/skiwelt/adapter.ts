import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the Intermaps JSON feed behind SkiWelt's interactive ski map (https://winter.intermaps.com/skiwelt). Same
// shape as Kronplatz's:
//   { lifts:  [{ id: "L_97928", status, popup: { title: "4EUB Brandstadl", subtitle: "gondola lift" } }],
//     slopes: [{ id: "R_97938", status, popup: { title: "75 Zweitausender", subtitle: "slope (medium)" } }], ... }
//
// The feed also lists the whole of KitzSki (connected at Pengelstein), always with status "unknown". Those items are
// dropped: lifts named with a KitzSki sector letter ("A1 Hahnenkammbahn", "D9 3-S-Bahn"), and anything whose title is
// also in KitzSki's own feed (the `kitzski` source) but has no status here. The reverse overlap, Westendorf's lifts
// and slopes listed in KitzSki's feed too, keeps its live status from this feed.
//
// Ids: titles start with the official number ("4EUB Brandstadl", "16 Streiteck+16a Streiteck", "100 b Astbergbahn"
// -> 100b); untitled numbers ("Muldenbahn") match by name. A few slopes come in several segments with the same title;
// they become one item, open when any segment is open.
//
// Status mapping (Intermaps codes, case-insensitive):
//   open                                          -> open
//   closed, in_preparation, out_of_order, ...     -> closed (anything matching /clos|prep|out_of/)
//   unknown, missing or any other code            -> unknown

interface IntermapsItem {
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

const NUMBER = /^(\d{1,3})(?:\s?([a-z]))?(?:\s+|$)/;
const KITZSKI_LIFT = /^[A-H]\d{1,2}\s/;
const NON_SKI = /toboggan|rodel|sledding|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun park|snow ?park|ski circuit/i;
const RANK: Record<ItemStatus, number> = { open: 2, closed: 1, unknown: 0 };

const titleOf = (it: IntermapsItem) => it.popup?.title?.replace(/\s+/g, ' ').trim() ?? '';

function parseFeed(body: string | undefined, key: string): IntermapsData & { lifts: IntermapsItem[]; slopes: IntermapsItem[] } {
  if (!body) throw new Error(`skiwelt: missing "${key}" response`);
  let data: IntermapsData;
  try {
    data = JSON.parse(body) as IntermapsData;
  } catch (e) {
    throw new Error(`skiwelt: ${key} response is not JSON (${(e as Error).message})`);
  }
  if (!data || !Array.isArray(data.lifts) || !Array.isArray(data.slopes)) {
    throw new Error(`skiwelt: ${key} JSON has no "lifts"/"slopes" arrays; feed format changed?`);
  }
  return data as IntermapsData & { lifts: IntermapsItem[]; slopes: IntermapsItem[] };
}

function parseItem(it: IntermapsItem, kind: 'run' | 'lift', kitzski: Set<string>): SourceItem | undefined {
  const title = titleOf(it);
  if (!title) return undefined;
  if (NON_SKI.test(it.popup?.subtitle ?? it.subtitle ?? '')) return undefined;
  const raw = it.status ?? it.popup?.status ?? undefined;
  const status = mapStatus(raw);
  if (kind === 'lift' && KITZSKI_LIFT.test(title)) return undefined;
  if (status === 'unknown' && kitzski.has(title)) return undefined;
  const num = NUMBER.exec(title);
  const id = num ? num[1] + (num[2] ?? '') : undefined;
  return { kind, source_name: title, ...(id ? { source_id: id } : {}), status, raw_status: raw };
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
    const data = parseFeed(raw.intermaps, 'intermaps');
    const kitz = parseFeed(raw.kitzski, 'kitzski');
    const kitzski = new Set([...kitz.lifts, ...kitz.slopes].map(titleOf).filter(Boolean));
    const lifts = mergeSegments(data.lifts.map((it) => parseItem(it, 'lift', kitzski)).filter((x): x is SourceItem => !!x));
    const runs = mergeSegments(data.slopes.map((it) => parseItem(it, 'run', kitzski)).filter((x): x is SourceItem => !!x));
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`skiwelt: parsed ${lifts.length} lifts and ${runs.length} runs from intermaps; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
