import { isRun, parseSkiAmade } from '../_shared/skiamade.ts';
import type { ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: Ski amadé's lift and slope pages (see _shared/skiamade.ts), one of each per mountain, keyed "<area>-lifts" and
// "<area>-runs" in resort.yaml.
//
// Every mountain numbers its runs from 1 and some names are on several of them, so an item's id is "<area>: <name>", with
// the difficulty when a mountain has two runs of that name ("hauser-kaibling: Höfi-Abfahrt (easy)").

// Typed as "others" or as a race track, but they are pistes on the map.
const PISTES = new Set([
  'galsterberg: Trainingspiste', 'galsterberg: Rennstrecke Galsterberg', 'fageralm: Speedy', 'fageralm: Permanente Rennstrecke',
]);

// The list has no name for this lift, so the parser calls it by its elevations.
const NAMES: Record<string, string> = { '1535-1865': 'Mitterhausalm II' };

const adapter: StatusAdapter = {
  parse(raw, config) {
    return config.status_sources.flatMap(({ key }) => {
      const [, sector, kind] = /^(.+)-(lift|run)s$/.exec(key) as unknown as [string, string, ItemKind];
      const list = parseSkiAmade(raw[key], `schladming: ${key}`)
        .filter((f) => kind === 'lift' || isRun(f) || PISTES.has(`${sector}: ${f.name}`))
        .map((f) => ({ ...f, name: NAMES[f.name] ?? f.name }));
      return list.map((f): SourceItem => {
        const twice = list.filter((o) => o.name === f.name).length > 1;
        return {
          kind,
          source_id: `${sector}: ${f.name}${twice ? ` (${f.type})` : ''}`,
          source_name: f.name,
          status: f.status,
          raw_status: f.raw_status,
          sector,
          ...(f.hours ? { hours: f.hours } : {}),
        };
      });
    });
  },
};

export default adapter;
