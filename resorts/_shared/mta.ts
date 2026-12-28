// Mountain Trails Agency (mta.ski), Georgia's state ski operator: one Next.js page with the lifts and trails of all its
// resorts in the flight text, rendered per request.
//   {"resorts":[{ slug, operationalInventory: { state: "ready", generatedAt, assets: [{ assetId, name, type: "lift" | "trail",
//     area, effectiveStatus, reason, lastVerifiedAt, operatingFrom, operatingTo }] } }]}
//
// The page says that opening needs an operator's confirmation for the current session, so OPEN is always today's, and
// everything is CLOSED (reason OUTSIDE_OPERATING_HOURS) in the evening. Several assets share a name; assetId tells them apart.
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { flightText, jsonAfter } from './next-flight.ts';

interface Asset {
  assetId: string;
  name: string;
  type: string;
  area: string | null;
  effectiveStatus: string;
  reason?: string | null;
  lastVerifiedAt?: string | null;
  operatingFrom?: string | null;
  operatingTo?: string | null;
}

interface Resort {
  slug: string;
  operationalInventory?: { state: string; generatedAt: string; assets: Asset[] };
}

const STATES: Record<string, ItemStatus> = {
  OPEN: 'open',
  CLOSED: 'closed',
  DISRUPTED: 'unknown', // "Delayed"
  PENDING_CONFIRMATION: 'unknown', // "Awaiting opening confirmation"
};
const KINDS: Record<string, SourceItem['kind']> = { lift: 'lift', trail: 'run' };

export interface MtaOptions {
  /** The resort's slug on mta.ski. */
  resort: string;
  /** For a resort that's two ski areas: the one to read. */
  area?: string;
}

export function mtaAdapter({ resort, area }: MtaOptions): StatusAdapter {
  const inventory = (html: string | undefined) => {
    // The marker's start leaves out the translations, which have a "resorts" too.
    const resorts = jsonAfter<Resort[]>(flightText(html ?? ''), 'null,{"resorts":');
    const found = resorts?.find((r) => r.slug === resort)?.operationalInventory;
    if (found?.state !== 'ready') throw new Error(`mta: no lifts and trails for ${resort} (state ${found?.state})`);
    const assets = found.assets.filter((a) => !area || a.area === area);
    for (const type of Object.keys(KINDS)) if (!assets.some((a) => a.type === type)) throw new Error(`mta: no ${type}s for ${area ?? resort}`);
    return { generatedAt: found.generatedAt, assets };
  };

  return {
    parse(raw, config) {
      const { generatedAt, assets } = inventory(raw.mta);
      const local = (iso: string) => {
        const [date, time] = new Date(iso).toLocaleString('sv-SE', { timeZone: config.timezone }).split(' ');
        return { date, time: time!.slice(0, 5) };
      };
      const today = local(generatedAt).date;
      return assets.map((a): SourceItem => {
        const kind = KINDS[a.type];
        const status = STATES[a.effectiveStatus];
        if (!kind || !status) throw new Error(`mta: ${a.name} is a ${a.type} with status ${a.effectiveStatus}`);
        const from = a.operatingFrom ? local(a.operatingFrom) : undefined;
        const to = a.operatingTo ? local(a.operatingTo) : undefined;
        return {
          kind,
          source_name: a.name.trim(),
          source_id: a.assetId,
          status,
          raw_status: a.reason ? `${a.effectiveStatus} (${a.reason})` : a.effectiveStatus,
          ...(from && to && from.date === today && to.date === today ? { hours: { opens: from.time, closes: to.time } } : {}),
        };
      });
    },
    sourceChangedAt: (raw) =>
      inventory(raw.mta)
        .assets.map((a) => a.lastVerifiedAt)
        .filter((t) => t != null)
        .sort()
        .at(-1),
  };
}
