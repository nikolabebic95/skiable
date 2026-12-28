import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { intermapsAdapter } from '../_shared/intermaps.ts';
import { facilityHours } from '../_shared/zugspitze-facilities.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts), plus today's lift hours from zugspitze.de.
//
// Lift titles start with the letter on the piste map ("C2 Rimmler-Moos-Lift I"), which is dropped. Runs start with their
// number. The feed also has the cogwheel train, which is on the Zugspitze, and the Wankbahn, which has no ski runs any
// more; the official list doesn't count either as a Garmisch-Classic lift.
//
// Runs 1, 4, 5a and 5b come as an upper ("oben") and a lower ("unten") part with one number, so splitRepeats adds the
// feed id to it. Their parts can differ, but the map can't always show that: 4 and 5a are mostly one line, and nothing
// says where 5b splits, so its upper line may reach into the lower part. When their halves disagree, the ones on such a
// line become unknown.

const NOT_HERE = /^(Bayerische Zugspitzbahn|Wankbahn)$/;
const UNCLEAR_SPLIT: [half: RegExp, other: RegExp][] = [
  [/^4 .* oben$/, /^4 .* unten$/],
  [/^4 .* unten$/, /^4 .* oben$/],
  [/^5a .* oben$/, /^5a .* unten$/],
  [/^5a .* unten$/, /^5a .* oben$/],
  [/^5b .* oben$/, /^5b .* unten$/],
];

const feed = intermapsAdapter({
  splitRepeats: true,
  cleanTitle: (t) => t.trim().replace(/^[A-L]\d? (?=\S)/, '').replace('Rimmler-Moos', 'Rimmlermoos'),
  skip: (title, kind) => kind === 'lift' && NOT_HERE.test(title),
  liftHours: (html) => facilityHours(html, 'garmisch-classic-lifts'),
});

const adapter: StatusAdapter = {
  ...feed,
  parse(raw, config) {
    const items = feed.parse(raw, config);
    const runs = items.filter((i) => i.kind === 'run');
    const unclear = UNCLEAR_SPLIT.flatMap(([half, other]) => {
      const a = runs.find((r) => half.test(r.source_name));
      const b = runs.find((r) => other.test(r.source_name));
      return a && b && a.status !== b.status ? [a] : [];
    });
    for (const run of unclear) run.status = 'unknown';
    return items;
  },
};

export default adapter;
