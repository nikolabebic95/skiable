// Lumiplay interactive maps, the newer Lumiplan product for French resorts: https://lumiplay.link/interactive-map/<name>/fr
//
// The map is an app that reads public JSON without a key. https://public.lumiplay.link/interactive-map/v1/map/name/<name>
// gives the map's id, and .../v1/map/<id>/ then has two files, which are a resort's two status sources:
//   `lumiplay`        dynamicPoiData?lang=fr  the state of every item by id, and today's hours where they differ from the usual
//   `lumiplay_names`  staticPoiData?lang=fr   each item's name, type and usual hours, and the stations with their items' ids
//
// Items that are neither a lift nor a piste (links, parks, cross-country, walks, sledding, shuttles) are left out, except those
// a resort names in `alsoRuns`.
//
// States, by the app's own colours:
//   OPEN, OPEN_PARTIAL                  -> open
//   OPEN_PEDESTRIAN_ONLY                -> closed: not for skiers
//   FORECAST*                           -> closed: planned, not open yet; also what an item becomes after its last hour
//   DELAYED*, STOPPED*                  -> closed: opening late, stopped
//   CLOSED, CLOSED_CONTEST              -> closed
//   OUT_OF_PERIOD*                      -> closed
//   NONE, OPEN_DOWNHILL_ONLY, any other -> unknown
// Some resorts leave a run OPEN and only say in its message that part of it is closed.
//
// Neither file says when the states were last changed; their Last-Modified is only when the server built them.
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { canonicalName } from '../../scripts/lib/match.ts';

interface Period {
  beginTime: string;
  endTime: string;
}
interface States {
  items: { id: number; openingStatus?: string; message?: { content?: string }; openingTimesReal?: Period[] }[];
}
interface Names {
  items: { data: { id: number; name: string; type: string; trailType?: string; trailLevel?: string; liftType?: string; openingTimesTheoretic?: Period[] } }[];
  resorts: { name: string; sectors: { itemIds: string[] }[] }[];
}

const STATES: [RegExp, { status: ItemStatus; basis?: string }][] = [
  [/^OPEN$/, { status: 'open' }],
  [/^OPEN_PARTIAL$/, { status: 'open', basis: 'partly open' }],
  [/^OPEN_PEDESTRIAN_ONLY$/, { status: 'closed', basis: 'open to pedestrians only' }],
  [/^FORECAST(_|$)/, { status: 'closed', basis: 'planned to open' }],
  [/^DELAYED(_|$)/, { status: 'closed', basis: 'opening delayed' }],
  [/^STOPPED(_|$)/, { status: 'closed', basis: 'stopped' }],
  [/^CLOSED$/, { status: 'closed' }],
  [/^CLOSED_CONTEST$/, { status: 'closed', basis: 'closed for a race' }],
  [/^OUT_OF_PERIOD(_|$)/, { status: 'closed', basis: 'out of season' }],
];
/** What one of Lumiplay's states means here. */
export function lumiplayState(state: string): { status: ItemStatus; basis?: string } {
  return STATES.find(([pattern]) => pattern.test(state))?.[1] ?? { status: 'unknown' };
}
const PARTLY = /parti\w*l\w*\s+(ouvert|open)|en partie (haute|basse) uniquement/i;
/** Mogul pistes have a type of their own. */
const PISTES = new Set(['DOWNHILL_SKIING', 'BUMP_TRAIL']);

function kindOf(type: string, trailType?: string): ItemKind | undefined {
  if (type === 'LIFT') return 'lift';
  return type === 'TRAIL' && PISTES.has(trailType ?? '') ? 'run' : undefined;
}

/** An item open twice a day has no single range, so it gets none. */
function hoursOf(periods?: Period[]) {
  return periods?.length === 1 ? parseTimeRange(`${periods[0].beginTime} - ${periods[0].endTime}`) : undefined;
}

export interface LumiplayOptions {
  /** Names of items of other kinds, such as race stadiums and boardercrosses, that the map draws as runs. */
  alsoRuns?: string[];
}

export function lumiplayAdapter({ alsoRuns = [] }: LumiplayOptions = {}) {
  const extraRuns = new Set(alsoRuns);
  return {
    parse(raw, config) {
      const read = <T>(key: string): T => {
        if (!raw[key]) throw new Error(`${config.id}: missing "${key}" response`);
        return JSON.parse(raw[key]) as T;
      };
      const states = new Map(read<States>('lumiplay').items.map((i) => [String(i.id), i]));
      const names = read<Names>('lumiplay_names');
      const byId = new Map(names.items.map(({ data }) => [String(data.id), data]));

      const items: { item: SourceItem; detail?: string }[] = [];
      for (const station of names.resorts) {
        for (const id of station.sectors.flatMap((s) => s.itemIds)) {
          const data = byId.get(id);
          const kind = data && (data.type === 'TRAIL' && extraRuns.has(data.name.trim()) ? 'run' : kindOf(data.type, data.trailType));
          if (!kind) continue;
          const now = states.get(id);
          const state = now?.openingStatus ?? '';
          const hours = hoursOf(now?.openingTimesReal?.length ? now.openingTimesReal : data.openingTimesTheoretic);
          items.push({
            item: {
              kind,
              source_name: data.name.trim(),
              ...lumiplayState(state === 'OPEN' && PARTLY.test(now?.message?.content ?? '') ? 'OPEN_PARTIAL' : state),
              raw_status: state,
              sector: station.name,
              ...(hours && { hours }),
            },
            detail: (data.trailLevel ?? data.liftType)?.toLowerCase().replaceAll('_', ' '),
          });
        }
      }
      for (const kind of ['run', 'lift'] as const) {
        if (!items.some(({ item }) => item.kind === kind && item.status !== 'unknown')) throw new Error(`${config.id}: no ${kind}s with a state in the "lumiplay" response`);
      }

      // Different items can share a name; the station tells them apart, and within a station the colour or the kind of lift.
      const sameName = (a: SourceItem, b: SourceItem) => a.kind === b.kind && canonicalName(a.source_name) === canonicalName(b.source_name);
      return items.map(({ item, detail }) => {
        const others = items.filter((o) => o.item !== item && sameName(o.item, item));
        if (!others.length) return item;
        const suffix = detail && others.some((o) => o.item.sector === item.sector) ? `${item.sector}, ${detail}` : item.sector;
        return { ...item, source_name: `${item.source_name} (${suffix})` };
      });
    },
  } satisfies StatusAdapter;
}
