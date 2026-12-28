// Taos Ski Valley: https://www.skitaos.com/weather, a Next.js page with its lift and slope lists in the flight text:
//   "areas":[{ name, slopes: [{ name, slug, open }], lifts: [{ name, slug, status: "open" | "closed" }] }]
//
// The totals at the top of the page count more slopes than it lists (120 and 101 on 2026-12-28, 51 and 44 of them open);
// it doesn't name the others. The page doesn't say when the lists last changed.
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { flightText, jsonAfter } from '../_shared/next-flight.ts';

interface Area {
  name: string;
  slopes?: { name: string; open?: boolean }[];
  lifts?: { name: string; status?: string }[];
}

const LIFT_STATES: Record<string, ItemStatus> = { open: 'open', closed: 'closed' };

const adapter: StatusAdapter = {
  parse(raw, config) {
    if (!raw.official) throw new Error(`${config.id}: missing "official" response`);
    const areas = jsonAfter<Area[]>(flightText(raw.official), '"areas":') ?? [];
    const runs = areas.flatMap((a) =>
      (a.slopes ?? []).map((s): SourceItem => ({
        kind: 'run',
        source_name: s.name.trim(),
        status: s.open === true ? 'open' : s.open === false ? 'closed' : 'unknown',
        raw_status: String(s.open),
        sector: a.name,
      })),
    );
    const lifts = areas.flatMap((a) =>
      (a.lifts ?? []).map((l): SourceItem => ({
        kind: 'lift',
        source_name: l.name.trim(),
        status: LIFT_STATES[l.status ?? ''] ?? 'unknown',
        raw_status: l.status,
        sector: a.name,
      })),
    );
    if (!runs.length || !lifts.length) throw new Error(`${config.id}: ${lifts.length} lifts and ${runs.length} runs on the page`);
    return [...runs, ...lifts];
  },
};

export default adapter;
