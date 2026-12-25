import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { collapseSpaces, parseFeed, readFeed } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind SkiWelt's interactive ski map
// (https://winter.intermaps.com/skiwelt).
//
// The feed also lists the whole of KitzSki (connected at Pengelstein), always with status "unknown". Those items are
// dropped: lifts named with a KitzSki sector letter ("A1 Hahnenkammbahn", "D9 3-S-Bahn"), and anything whose title is
// also in KitzSki's own feed (the `kitzski` source) but has no status here. The reverse overlap, Westendorf's lifts
// and slopes listed in KitzSki's feed too, keeps its live status from this feed.
//
// Ids: titles start with the official number ("4EUB Brandstadl", "16 Streiteck+16a Streiteck", "100 b Astbergbahn"
// -> 100b); untitled numbers ("Muldenbahn") match by name. A few slopes come in several segments with the same title.

const NUMBER = /^(\d{1,3})(?:\s?([a-z]))?(?:\s+|$)/;
const KITZSKI_LIFT = /^[A-H]\d{1,2}\s/;

function number(title: string): string | undefined {
  const m = NUMBER.exec(title);
  return m ? m[1] + (m[2] ?? '') : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, config) {
    const feed = readFeed(raw, 'intermaps', config.id);
    const kitz = readFeed(raw, 'kitzski', config.id);
    const kitzski = new Set([...kitz.lifts, ...kitz.slopes].map((it) => collapseSpaces(it.popup?.title ?? '').trim()));
    return parseFeed(feed, config.id, {
      runNumber: number,
      liftNumber: number,
      nonSki: /toboggan|rodel|sledding|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun park|snow ?park|ski circuit/i,
      skip: (title, kind, status) => (kind === 'lift' && KITZSKI_LIFT.test(title)) || (status === 'unknown' && kitzski.has(title)),
      mergeSegments: true,
    });
  },
};

export default adapter;
