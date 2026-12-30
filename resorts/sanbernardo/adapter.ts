import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { settleSharedLine, unknownWhenDifferent } from '../_shared/shared-line.ts';

// Source: https://www.larosiere.ski/fr/ouvertures, a Next.js page. Its data is in self.__next_f.push([1,"..."]) scripts, which
// join into one text with "openingDataWinter" -> "sectorBlocksByDomain": { larosiere: [block], lathuile: [block] }. A block is
// { name, lifts, slopes }, an item { name, openingStatus, openingStatusLastUpdate, openingHours: "09:20-15:50" }.
// La Thuile's own list (www.lathuile.it) has the same states for its side, so this one page covers both.
//
// Status mapping (the codes are in the page's own script):
//   open, closing-risk                                  -> open
//   closed, out-of-period (not opened yet this season),
//   should-open, opening-in-progress, momentary-stop    -> closed
//   anything else, including partially-open             -> unknown
//
// La Thuile's names start with the piste number, which OpenStreetMap has too, so it is the source_id. Numbers of several items
// ("7 SAN BERNARDO ALTA", "7 SAN BERNARDO BASSA") stay in the name instead.

const SIDES = { larosiere: 'La Rosière', lathuile: 'La Thuile' };
const STATUS: Record<string, ItemStatus> = {
  open: 'open',
  'closing-risk': 'open',
  closed: 'closed',
  'out-of-period': 'closed',
  'should-open': 'closed',
  'opening-in-progress': 'closed',
  'momentary-stop': 'closed',
};

/** Parts of a run that share a line in OpenStreetMap. */
const NOT_SEPARATE = [
  /^6 (- )?LA NOUVA\b/, /^7 SAN BERNARDO /, /^18 PONTEILLES /, /^20 PROMENADE /, /^23 TOURIASSE /, /^26 LIAISON /,
  /^(PAPILLON|PERDRIX)$/,
];
/** Two lifts side by side, each with its own line, and nothing says which line is which. */
const LOOK_ALIKE = /^BELLECOMBE 1\b/;

interface Entry {
  name: string;
  openingStatus: string;
  openingStatusLastUpdate?: string;
  openingHours?: string | null;
}

type Blocks = Record<string, { lifts?: Entry[]; slopes?: Entry[] }[]>;

/** The JSON value at the start of `s`. */
function firstJson(s: string): string {
  let depth = 0;
  for (const m of s.matchAll(/"(?:[^"\\]|\\.)*"|[[\]{}]/g)) {
    if (m[0] === '{' || m[0] === '[') depth++;
    else if ((m[0] === '}' || m[0] === ']') && --depth === 0) return s.slice(0, m.index + 1);
  }
  throw new Error('sanbernardo: unrecognised structure (the data ends early)');
}

function readBlocks(raw: Record<string, string>): Blocks {
  if (!raw.status) throw new Error('sanbernardo: missing raw response "status"');
  const text = [...raw.status.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1]) as string).join('');
  const key = '"sectorBlocksByDomain":';
  const winter = text.indexOf('"openingDataWinter"');
  const start = winter < 0 ? -1 : text.indexOf(key, winter);
  if (start < 0) throw new Error('sanbernardo: unrecognised structure (no winter data)');
  const blocks = JSON.parse(firstJson(text.slice(start + key.length))) as Blocks;
  for (const side of Object.keys(SIDES)) {
    for (const kind of ['lifts', 'slopes'] as const) {
      const entries = (blocks[side] ?? []).flatMap((b) => b[kind] ?? []);
      if (!entries.length || entries.some((e) => !e.name || !e.openingStatus)) {
        throw new Error(`sanbernardo: unrecognised structure (${kind} of ${side})`);
      }
    }
  }
  return blocks;
}

function hours(e: Entry): { hours?: Hours } {
  const m = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(e.openingHours ?? '');
  return m && e.openingStatus !== 'out-of-period' ? { hours: { opens: m[1], closes: m[2] } } : {};
}

const adapter: StatusAdapter = {
  parse(raw) {
    const blocks = readBlocks(raw);
    const items = Object.entries(SIDES).flatMap(([side, sector]) => blocks[side].flatMap((b) => {
      const item = (kind: SourceItem['kind'], e: Entry): SourceItem => ({
        kind,
        source_name: e.name.replace(/\s+/g, ' ').trim().replace(/^(?:TSD|TS|TK) /, ''),
        status: STATUS[e.openingStatus] ?? 'unknown',
        raw_status: e.openingStatus,
        ...(e.openingStatus === 'momentary-stop' ? { basis: 'on hold' } : {}),
        sector,
        ...hours(e),
      });
      return [...(b.lifts ?? []).map((e) => item('lift', e)), ...(b.slopes ?? []).map((e) => item('run', e))];
    }));

    for (const part of NOT_SEPARATE) settleSharedLine(items.filter((i) => part.test(i.source_name)));
    unknownWhenDifferent(items.filter((i) => LOOK_ALIKE.test(i.source_name)));

    const numbered = (i: SourceItem) => (i.kind === 'run' && i.sector === SIDES.lathuile ? /^(\d+[A-Z]?) (?:- )?(.+)$/.exec(i.source_name) : null);
    const numbers = items.map((i) => numbered(i)?.[1]);
    return items.map((i) => {
      const m = numbered(i);
      return m && numbers.filter((n) => n === m[1]).length === 1 ? { ...i, source_id: m[1], source_name: m[2] } : i;
    });
  },
  /** The page's own update time is just when it was rendered. The side that changed longest ago says whether either has stopped. */
  sourceChangedAt(raw) {
    const blocks = readBlocks(raw);
    const latest = Object.keys(SIDES).map((side) =>
      blocks[side].flatMap((b) => [...(b.lifts ?? []), ...(b.slopes ?? [])]).map((e) => e.openingStatusLastUpdate ?? '').sort().at(-1)!);
    return latest.every(Boolean) ? latest.sort()[0] : undefined;
  },
};

export default adapter;
