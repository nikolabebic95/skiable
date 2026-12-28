import { panoraamaAdapter } from '../_shared/panoraama.ts';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the data files of the slope map on https://ski.yllas.fi/rinteet-ja-hissit/rinnekartta/, one set for each side of
// the fell; see _shared/panoraama.ts.
//
// Left out: the summer bike trails, the Snow-Kart tracks (colour "ora"; sledges, not skis) and the skinning routes (colour
// "R"; uphill).
const NOT_FOR_SKIING_DOWN = new Set(['ora', 'R']);

const side = (file: string, prefix: string, sector: string, firstBikeTrail = Infinity) => ({
  base: `${file}_scripti`,
  today: { run: `${file}_ri`, lift: `${file}_hi` },
  prefix,
  run: { number: '', name: '_nimi', fields: '' },
  lift: '_hi',
  sector,
  skip: ({ kind, row, colour }: { kind: string; row: number; colour: string }) =>
    kind === 'run' && (row >= firstBikeTrail || NOT_FOR_SKIING_DOWN.has(colour)),
});

const sides = panoraamaAdapter('yllas', [
  // From row 35 on, the map draws the slopes of this file as bike trails.
  side('isoyllas', 'iy', 'Ylläsjärvi', 35),
  side('yllasski', 'ys', 'Äkäslompolo'),
]);

/** Both sides list the slopes that connect them, under the same number. Lifts have separate numbers, but both sides have
 *  one called Perhe. */
function mergeSides(items: SourceItem[]): SourceItem[] {
  const out: SourceItem[] = [];
  for (const item of items) {
    const other = out.find((o) => o.kind === item.kind && (item.source_id ? o.source_id === item.source_id : o.source_name === item.source_name));
    if (!other) out.push(item);
    else if (item.kind === 'lift') {
      out.push({ ...item, source_name: `${item.source_name} (${item.sector})` });
      other.source_name += ` (${other.sector})`;
    } else if (other.status !== item.status) {
      Object.assign(other, { status: 'unknown', basis: 'the two sides report it differently', raw_status: `${other.raw_status} / ${item.raw_status}` });
    }
  }
  return out;
}

const adapter: StatusAdapter = { ...sides, parse: (raw) => mergeSides(sides.parse(raw)) };

export default adapter;
