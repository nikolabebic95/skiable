// Mowi maps (https://app.mowi.ski/?area=<id>), which some resorts in the Alps show on their site.
// https://info.mowi.space/realTimeInfo/<id>/<lang> is the live part of the map, one small JSON file:
//   { pois: { list: { <id>: { name, isOpen, primaryService, … } } }, tracks: { list: { <id>: { name, isOpen, typology, … } } }, … }
// It doesn't say when it was updated.
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

interface MowiItem {
  name: string;
  isOpen?: unknown;
  /** Of a poi: what it is, such as aerialway_gondola or ski_lift. */
  primaryService?: string;
  /** Of a track: alpine_skiing for a piste. */
  typology?: string;
}

interface MowiLive {
  pois?: { list?: Record<string, MowiItem> };
  tracks?: { list?: Record<string, MowiItem> };
}

const isLift = (i: MowiItem) => /^(aerialway_|ski_lift$)/.test(i.primaryService ?? '');
const isRun = (i: MowiItem) => i.typology === 'alpine_skiing';
const statusOf = (open: unknown): ItemStatus => (open === true ? 'open' : open === false ? 'closed' : 'unknown');

function itemsOf(kind: ItemKind, list: Record<string, MowiItem>): SourceItem[] {
  const all = Object.entries(list).map(([id, i]) => ({ id, name: i.name.replace(/\s+/g, ' ').trim(), open: i.isOpen }));
  return all.map(({ id, name, open }) => ({
    kind,
    source_name: name,
    // Mowi's own id, only for items that share a name.
    ...(all.filter((o) => o.name === name).length > 1 ? { source_id: id } : {}),
    status: statusOf(open),
    ...(open === undefined ? {} : { raw_status: `isOpen: ${open}` }),
  }));
}

/** The adapter for a resort whose source is a Mowi map with the key `mowi`. */
export function mowiAdapter() {
  return {
    parse(raw: RawResponses, config) {
      if (!raw.mowi) throw new Error(`${config.id}: missing "mowi" response`);
      const live = JSON.parse(raw.mowi) as MowiLive;
      const pick = (list: Record<string, MowiItem> | undefined, is: (i: MowiItem) => boolean) =>
        Object.fromEntries(Object.entries(list ?? {}).filter(([, i]) => is(i)));
      const items = [...itemsOf('lift', pick(live.pois?.list, isLift)), ...itemsOf('run', pick(live.tracks?.list, isRun))];
      for (const kind of ['lift', 'run'] as const) {
        if (!items.some((i) => i.kind === kind)) throw new Error(`${config.id}: no ${kind}s in the Mowi response`);
      }
      return items;
    },
  } satisfies StatusAdapter;
}
