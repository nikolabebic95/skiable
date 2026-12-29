import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://www.lescontamines.net/json/ouvertures.json, which the site's live map reloads every minute.
// Each sector (VILLAGE, MONTJOIE, ROSELETTE, TIERCES, HAUTELUCE) holds its lifts and runs by name: {"TK_DU_PLAN": {"Type": "TK",
// "Etat": "P", "Heuredeb": "09:15", "Heurefin": "16:10", "dateetat": "2026-12-28T16:21:00.000+01:00", ...}, ...}. SECTEURS has
// the state of each sector as a whole, and the other keys aren't about lifts or runs.
//
// "Type" is a kind of lift (TC, TS, TK, TLC) or "A" for a run, with its colour in "Niveau". "S" is the snow park, left out.
//
// "Etat", by the site's legend:
//   O (open)       -> open
//   P (forecast)   -> closed: planned, not open. Lifts change to it when they close in the evening. Runs mostly stay O.
//   F (closed)     -> closed
//   H (off season) -> closed
//   anything else  -> unknown
//
// "dateetat" is when the item last changed; "datemaj" is only when the file was made.
interface Item {
  Type?: string;
  Etat?: string;
  Heuredeb?: string;
  Heurefin?: string;
  dateetat?: string;
}

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  O: { status: 'open' },
  P: { status: 'closed', basis: 'planned to open' },
  F: { status: 'closed' },
  H: { status: 'closed', basis: 'out of season' },
};
const LIFT_TYPES = ['TC', 'TS', 'TK', 'TLC'];

function entries(json: string | undefined): { sector: string; name: string; item: Item }[] {
  if (!json) throw new Error('lescontamines: missing "official" response');
  const sectors = JSON.parse(json) as Record<string, Record<string, Item>>;
  return Object.entries(sectors)
    .filter(([sector]) => sector !== 'SECTEURS')
    .flatMap(([sector, items]) => Object.entries(items ?? {}).map(([name, item]) => ({ sector, name, item })))
    .filter(({ item }) => item?.Type === 'A' || LIFT_TYPES.includes(item?.Type ?? ''));
}

export default {
  parse(raw) {
    const items = entries(raw.official).map(({ sector, name, item }): SourceItem => {
      const hours = parseTimeRange(`${item.Heuredeb ?? ''} - ${item.Heurefin ?? ''}`);
      return {
        kind: item.Type === 'A' ? 'run' : 'lift',
        source_name: name.replace(/_/g, ' '),
        ...(STATES[item.Etat ?? ''] ?? { status: 'unknown' }),
        raw_status: item.Etat ?? '',
        sector,
        ...(hours && { hours }),
      };
    });
    for (const kind of ['run', 'lift'] as const) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`lescontamines: no ${kind}s with a state in the "official" response`);
    }
    return items;
  },
  sourceChangedAt(raw) {
    const times = entries(raw.official).map(({ item }) => Date.parse(item.dateetat ?? '')).filter((t) => !Number.isNaN(t));
    return times.length ? new Date(Math.max(...times)).toISOString() : undefined;
  },
} satisfies StatusAdapter;
