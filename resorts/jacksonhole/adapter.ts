import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the JSON behind https://www.jacksonhole.com/mountain-report. It's rebuilt every few minutes.
// Terrain parks are left out, as in the resort's own trail total; some are named after the run they're on.

interface Item {
  name: string;
  openingStatus?: string;
  trailLevel?: string;
  message?: string;
}
interface Feed {
  respTimestamp: string;
  lifts: Record<string, Item>;
  trails: Record<string, Item>;
}

// The states the report page knows. A trail can also have none.
const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  OPEN: { status: 'open' },
  CLOSED: { status: 'closed' },
  HOLD: { status: 'closed', basis: 'on hold' },
  FORECAST: { status: 'unknown', basis: 'expected, but not reported open yet' },
};

function readFeed(json: string | undefined): Feed {
  if (!json) throw new Error('jacksonhole: missing "official" response');
  return JSON.parse(json) as Feed;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const feed = readFeed(raw.official);
    const read = (kind: SourceItem['kind'], list: Record<string, Item> | undefined): SourceItem[] => {
      const items = Object.values(list ?? {}).filter((i) => i.trailLevel !== 'TERRAIN_PARKS');
      if (!items.length) throw new Error(`jacksonhole: no ${kind}s in the feed`);
      return items.map((i) => ({
        kind,
        source_name: i.name.trim(),
        ...(STATES[i.openingStatus ?? ''] ?? { status: 'unknown' }),
        raw_status: [i.openingStatus, i.message].filter(Boolean).join(': '),
      }));
    };
    return [...read('lift', feed.lifts), ...read('run', feed.trails)];
  },

  updatedAt(raw) {
    const { respTimestamp } = readFeed(raw.official);
    const time = new Date(respTimestamp);
    if (Number.isNaN(time.getTime())) throw new Error(`jacksonhole: unexpected respTimestamp "${respTimestamp}"`);
    return time;
  },
};

export default adapter;
