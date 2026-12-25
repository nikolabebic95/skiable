import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { collapseSpaces } from '../_shared/intermaps.ts';

// Source: the two JSON lists skiwelt.at loads into its lift status and slope status pages. Shape (abridged):
//   lifts:  { items:      [{ number: "1", title: "6er Gondelbahn Hochbrixen", state: "opened", region: { title } }] }
//   slopes: { facilities: [{ identifier: "1a", title: "Streif", status: 2, type: "skiroute", region: "SkiWelt ..." }] }
//
// Statuses are read the way those pages show and count them:
//   opened, 1                                               -> open
//   closed 2, restricted 3, openedpartly 4, inpreparation 5,
//   underconstruction 6, technicaldisorder 7,
//   openedtomorrow 10                                       -> closed (openedpartly too: the site gives it the closed
//                                                              icon and leaves it out of its open count)
//   none, noState, 0, missing or any other code             -> unknown
//
// Numbers are the official ones, but several slopes can share one ("66 Südhang Abfahrt", "66 Skimovie Strecke").

const OPEN = new Set(['opened', '1']);
const CLOSED = new Set([
  'closed', 'restricted', 'openedpartly', 'inpreparation', 'underconstruction', 'technicaldisorder', 'openedtomorrow',
  '2', '3', '4', '5', '6', '7', '10',
]);

interface Lift {
  number?: string;
  title?: string;
  state?: string;
}

interface Slope {
  identifier?: string;
  title?: string;
  status?: number;
}

function mapStatus(code: string): ItemStatus {
  if (OPEN.has(code)) return 'open';
  return CLOSED.has(code) ? 'closed' : 'unknown';
}

function readList<T>(raw: RawResponses, key: string, field: string, resortId: string): T[] {
  const body = raw[key];
  if (!body) throw new Error(`${resortId}: missing "${key}" response`);
  let data: Record<string, unknown> | null;
  try {
    data = JSON.parse(body) as Record<string, unknown> | null;
  } catch (e) {
    throw new Error(`${resortId}: ${key} response is not JSON (${(e as Error).message})`);
  }
  const list = data?.[field];
  if (!Array.isArray(list) || !list.length) throw new Error(`${resortId}: ${key} JSON has no "${field}"; format changed?`);
  return list as T[];
}

function toItem(kind: ItemKind, number: string | undefined, title: string | undefined, code: unknown): SourceItem[] {
  const name = collapseSpaces(title ?? '').trim();
  if (!name) return [];
  const id = number?.trim();
  const raw_status = String(code ?? '');
  return [{ kind, source_name: name, ...(id ? { source_id: id } : {}), status: mapStatus(raw_status), raw_status }];
}

const adapter: StatusAdapter = {
  parse(raw, config) {
    const lifts = readList<Lift>(raw, 'lifts', 'items', config.id);
    const slopes = readList<Slope>(raw, 'slopes', 'facilities', config.id);
    return [
      ...slopes.flatMap((s) => toItem('run', s.identifier, s.title, s.status)),
      ...lifts.flatMap((l) => toItem('lift', l.number, l.title, l.state)),
    ];
  },
  // The older of the two, as either list can freeze.
  sourceChangedAt: (raw) =>
    [raw.lifts!, raw.slopes!].flatMap((body) => (JSON.parse(body) as { meta?: { lastUpdate?: string } }).meta?.lastUpdate ?? []).sort()[0],
};

export default adapter;
