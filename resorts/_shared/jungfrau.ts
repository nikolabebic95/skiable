import type { ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.jungfrau.ch/api/live-data/resort, the JSON behind the site's slope report. It has three areas:
// grindelwald_wengen, grindelwald_first and muerren_schilthorn. The last is another operator's, so it is a resort of its own.
//
// Status mapping: OPEN -> open, CLOSED -> closed, IN_PREPARATION -> closed (not open yet), UNAVAILABLE -> closed, because the
// site itself draws and labels those as closed. Anything else -> unknown.
//
// Besides pistes and lifts the lists have hikes, sledge runs, parks, buses and avalanche levels. VALLEY_RUN entries sum up
// several pistes that are also listed on their own. Railways are listed whole (showInReport) and again per section.
//
// One piste number covers several sections with their own states, so items go by the source's track and lift ids.

const STATUS: Record<string, ItemStatus> = { OPEN: 'open', CLOSED: 'closed', IN_PREPARATION: 'closed', UNAVAILABLE: 'closed' };
const PISTES = new Set(['PISTE_EASY', 'PISTE_MEDIUM', 'PISTE_HARD', 'PISTE_VARIANT', 'PISTE_COMBINED']);
const NOT_LIFTS = new Set(['BUS', 'SKI_BUS', 'AVALANCHE_INFO']);

interface Entry {
  name: string;
  status: string;
  showInReport: boolean;
}
interface Area {
  lastUpdated: string;
  resort: { id: string };
  lifts: (Entry & { liftType: string; sismediaLiftId: string })[];
  tracks: (Entry & { trackType: string; sismediaTrackId?: string })[];
}

/** By the feed's area id: the prefix of its items' ids, and the sector to show. */
export type JungfrauAreas = Record<string, { key: string; sector?: string }>;

function areas(raw: RawResponses, resortId: string, wanted: JungfrauAreas): Area[] {
  if (!raw.report) throw new Error(`${resortId}: missing raw response "report"`);
  const all = (JSON.parse(raw.report) as { resorts?: Area[] }).resorts ?? [];
  return Object.keys(wanted).map((id) => {
    const area = all.find((a) => a.resort?.id === id);
    if (!area?.lifts?.length || !area.tracks?.length) throw new Error(`${resortId}: no lifts or pistes for "${id}"`);
    return area;
  });
}

/** The adapter for a resort that is some of the feed's areas. */
export function jungfrauAdapter(wanted: JungfrauAreas) {
  return {
    parse(raw, config) {
      return areas(raw, config.id, wanted).flatMap((area) => {
        const { key, sector } = wanted[area.resort.id];
        const item = (kind: SourceItem['kind'], id: string, e: Entry): SourceItem => ({
          kind,
          source_name: e.name.trim(),
          source_id: `${key}-${id}`,
          status: STATUS[e.status] ?? 'unknown',
          raw_status: e.status,
          ...(sector ? { sector } : {}),
        });
        return [
          ...area.lifts.filter((l) => l.showInReport && !NOT_LIFTS.has(l.liftType)).map((l) => item('lift', l.sismediaLiftId, l)),
          ...area.tracks.filter((t) => t.showInReport && PISTES.has(t.trackType) && t.sismediaTrackId).map((t) => item('run', t.sismediaTrackId!, t)),
        ];
      });
    },
    // The oldest of the areas, as each can freeze on its own.
    sourceChangedAt: (raw, config) => areas(raw, config.id, wanted).map((a) => a.lastUpdated).sort()[0],
  } satisfies StatusAdapter;
}
