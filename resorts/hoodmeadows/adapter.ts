// Sources: the JSON behind skihood.com's mountain report, a list of sectors with their lifts, and one with their trails. The
// states are Lumiplay's (resorts/_shared/lumiplay.ts).
//
// The trails' states are only partly kept up, so these count as unknown:
//   OUT_OF_PERIOD  what a trail says until someone sets it. Trails groomed last night under a running lift still say it.
//   any state last set before this season
//
// Left out: cross-country trails, and the gates into Heather Canyon ("Moon Bowl Gate"), whose bowls have states of their own and
// can be closed behind an open gate. A-Zone counts as a gate too, but is listed among the bowls.
import type { RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { lumiplayState } from '../_shared/lumiplay.ts';

interface Poi {
  id: string;
  name: string;
  openingStatus: string;
  /** With an offset. */
  lastModified?: string;
  openingTimesReal?: { beginTime: string; endTime: string }[];
  trailType?: string;
  groomingStatus?: string;
}
interface Sector {
  name: string;
  lifts?: Poi[];
  trails?: Poi[];
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const isRun = (poi: Poi) => poi.trailType === 'DOWNHILL_SKIING' || (poi.trailType === 'GATE' && !/\bgate$/i.test(clean(poi.name)));

function read(raw: RawResponses, config: ResortConfig, key: 'lifts' | 'runs'): { poi: Poi; sector: string }[] {
  if (!raw[key]) throw new Error(`${config.id}: missing "${key}" response`);
  const sectors = (JSON.parse(raw[key]) as { data?: Sector[] }).data ?? [];
  const list = sectors.flatMap((s) => ((key === 'lifts' ? s.lifts : s.trails) ?? []).map((poi) => ({ poi, sector: clean(s.name) })));
  const wanted = key === 'lifts' ? list : list.filter(({ poi }) => isRun(poi));
  if (!wanted.length) throw new Error(`${config.id}: no ${key} in the "${key}" response`);
  return wanted;
}

const changed = (list: { poi: Poi }[]) => Math.max(...list.map(({ poi }) => Date.parse(poi.lastModified ?? '')).filter(Number.isFinite));

/** The October 1 before `time`. */
function seasonStart(time: number): number {
  const year = new Date(time).getUTCFullYear();
  const october = Date.UTC(year, 9, 1);
  return october <= time ? october : Date.UTC(year - 1, 9, 1);
}

function runState(poi: Poi, season: number): Pick<SourceItem, 'status' | 'basis'> {
  if (poi.openingStatus.startsWith('OUT_OF_PERIOD')) {
    return { status: 'unknown', basis: poi.groomingStatus === 'GROOMED' ? 'groomed, but not reported open' : 'not reported open or closed' };
  }
  if (!(Date.parse(poi.lastModified ?? '') >= season)) return { status: 'unknown', basis: 'not updated this season' };
  const state = lumiplayState(poi.openingStatus);
  return state.status === 'open' && !state.basis && poi.groomingStatus === 'GROOMED' ? { status: 'open', basis: 'groomed' } : state;
}

const adapter: StatusAdapter = {
  parse(raw, config) {
    const lifts = read(raw, config, 'lifts').map(({ poi }): SourceItem => {
      const times = poi.openingTimesReal ?? [];
      const hours = times.length === 1 ? parseTimeRange(`${times[0].beginTime} - ${times[0].endTime}`) : undefined;
      return { kind: 'lift', source_name: clean(poi.name), ...lumiplayState(poi.openingStatus), raw_status: poi.openingStatus, ...(hours && { hours }) };
    });
    const trails = read(raw, config, 'runs');
    const season = seasonStart(changed(trails));
    const runs = trails.map(({ poi, sector }): SourceItem => {
      // Some names are used twice, in two sectors.
      const twice = trails.some((o) => o.sector !== sector && clean(o.poi.name) === clean(poi.name));
      return {
        kind: 'run',
        source_name: twice ? `${clean(poi.name)} (${sector})` : clean(poi.name),
        ...runState(poi, season),
        raw_status: poi.openingStatus,
        sector,
      };
    });
    return [...lifts, ...runs];
  },

  /** The older of the newest lift change and the newest trail change, so either one getting stuck shows. */
  sourceChangedAt(raw, config) {
    const oldest = Math.min(changed(read(raw, config, 'lifts')), changed(read(raw, config, 'runs')));
    return Number.isFinite(oldest) ? new Date(oldest).toISOString() : undefined;
  },
};

export default adapter;
