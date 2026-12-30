// Powder Mountain: https://powdermountain.com/conditions, a Next.js page with its Lumiplan data in the flight text:
//   "status":{"sectorsData":[{ name, trails: [...], lifts: [...] }]}
// The page has two more, empty "sectorsData" after it. The states are Lumiplay's (resorts/_shared/lumiplay.ts); FORECAST is
// shown as "Expected". It's what an item says before it opens, and again after closing time.
//
// The "Adventure Terrain" sector has gates, one per area, which repeat the names of areas and runs, so they're left out.
//
// Two runs called "Cat Walk" and two called "Sun Slope" are each one line on the map. The matching would skip a name whose items
// differ, so matching.yaml links both to the line, which shows open when either is.
import type { RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { lumiplayState } from '../_shared/lumiplay.ts';
import { flightText, jsonAfter } from '../_shared/next-flight.ts';

interface Poi {
  name: string;
  openingStatus: string;
  /** With an offset. */
  lastModified?: string;
  openingTimesTh?: { beginTime: string; endTime: string }[];
  trailType?: string;
}
interface Sector {
  name: string;
  trails?: Poi[];
  lifts?: Poi[];
}

function read(raw: RawResponses, config: ResortConfig) {
  if (!raw.official) throw new Error(`${config.id}: missing "official" response`);
  const sectors = jsonAfter<Sector[]>(flightText(raw.official), '"status":{"sectorsData":');
  const list = (kind: SourceItem['kind'], key: 'trails' | 'lifts') =>
    (sectors ?? []).flatMap((s) => (s[key] ?? []).filter((p) => kind === 'lift' || p.trailType === 'DOWNHILL_SKIING').map((poi) => ({ kind, poi, sector: s.name.trim() })));
  const runs = list('run', 'trails');
  const lifts = list('lift', 'lifts');
  if (!runs.length || !lifts.length) throw new Error(`${config.id}: ${lifts.length} lifts and ${runs.length} runs on the page`);
  return [...runs, ...lifts];
}

const adapter: StatusAdapter = {
  parse(raw, config) {
    return read(raw, config).map(({ kind, poi, sector }): SourceItem => {
      const times = poi.openingTimesTh ?? [];
      const hours = times.length === 1 ? parseTimeRange(`${times[0].beginTime} - ${times[0].endTime}`) : undefined;
      return {
        kind,
        source_name: poi.name.trim(),
        ...lumiplayState(poi.openingStatus),
        raw_status: poi.openingStatus,
        sector,
        ...(hours && { hours }),
      };
    });
  },

  /** The newest change to any of the lifts and runs. */
  sourceChangedAt(raw, config) {
    const newest = Math.max(...read(raw, config).map(({ poi }) => Date.parse(poi.lastModified ?? '')).filter(Number.isFinite));
    return Number.isFinite(newest) ? new Date(newest).toISOString() : undefined;
  },
};

export default adapter;
