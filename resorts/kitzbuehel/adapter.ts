import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: the JSON behind kitzski.at's lift status page, the Micado "ListFacilities" API proxied by the site. Shape (abridged):
//   { meta: { lastUpdate }, facilities: [{ identifier: "A1", title: "A1 Hahnenkammbahn", type: "ropeway", status: 1,
//     operatingText: "Normalbetrieb" }, { identifier: "2a", title: "2a Pletzerwald", type: "easy-piste", status: 1 }, ...] }
// Facilities also include huts, webcams, parking, snow parks etc.; only lifts, pistes and ski routes are read.
// `identifier` is the lift letter+number or the piste number, which is also the OSM `ref`. Piste numbers repeat
// (three pistes are numbered 21), so matching still checks names.
// Status: 1 -> open, 2 -> closed, anything else -> unknown.
// Hours: `openingHours` ("08:30 - 16:00") on lifts that publish them.

interface Facility {
  identifier?: string;
  title?: string;
  type?: string;
  status?: number | null;
  operatingText?: string;
  /** "08:30 - 16:00"; present on lifts with published hours (and on huts, which aren't read). */
  openingHours?: string;
}

const LIFT = /ropeway|gondola|cablecar|chairlift|draglift|conveyor/;
const RUN = /piste|skiroute/;

function kindOf(type: string): ItemKind | undefined {
  if (RUN.test(type)) return 'run';
  if (LIFT.test(type)) return 'lift';
  return undefined;
}

function mapStatus(s: number | null | undefined): ItemStatus {
  if (s === 1) return 'open';
  if (s === 2) return 'closed';
  return 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.facilities;
    if (!body) throw new Error('kitzbuehel: missing "facilities" response');
    let data: { facilities?: Facility[] };
    try {
      data = JSON.parse(body);
    } catch (e) {
      throw new Error(`kitzbuehel: facilities response is not JSON (${(e as Error).message})`);
    }
    if (!data || !Array.isArray(data.facilities)) throw new Error('kitzbuehel: no "facilities" array; API format changed?');
    const items: SourceItem[] = [];
    for (const f of data.facilities) {
      const kind = kindOf(f.type ?? '');
      const title = f.title?.replace(/\s+/g, ' ').trim();
      if (!kind || !title) continue;
      const id = f.identifier?.trim();
      const hours = parseTimeRange(f.openingHours);
      items.push({
        kind,
        source_name: title,
        ...(id ? { source_id: id } : {}),
        status: mapStatus(f.status),
        raw_status: [f.status, f.type, f.operatingText].filter((x) => x !== undefined && x !== null && x !== '').join('; '),
        ...(hours ? { hours } : {}),
      });
    }
    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (lifts === 0 || runs === 0) throw new Error(`kitzbuehel: parsed ${lifts} lifts and ${runs} runs; expected both > 0`);
    return items;
  },
  sourceChangedAt: (raw) => (JSON.parse(raw.facilities!) as { meta?: { lastUpdate?: string } }).meta?.lastUpdate,
};

export default adapter;
