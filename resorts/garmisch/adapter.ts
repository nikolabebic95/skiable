import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { intermapsAdapter } from '../_shared/intermaps.ts';
import { settleSharedLine } from '../_shared/shared-line.ts';
import { facilityHours } from '../_shared/zugspitze-facilities.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts), plus today's lift hours from zugspitze.de.
//
// Lift titles start with the letter on the piste map ("C2 Rimmler-Moos-Lift I"), which is dropped. Runs start with their
// number. The feed also has the cogwheel train, which is on the Zugspitze, and the Wankbahn, which has no ski runs any
// more; the official list doesn't count either as a Garmisch-Classic lift.
//
// Runs 1, 4, 5a and 5b come as an upper ("oben") and a lower ("unten") part with one number, so splitRepeats adds the
// feed id to it. Their parts can differ, but the map can't always show that: 4 and 5a are mostly one line, which shows open
// when either half is. Nothing says where 5b splits, so its upper line may reach into the lower part: when only the lower
// half is open, the upper one is unknown.

const NOT_HERE = /^(Bayerische Zugspitzbahn|Wankbahn)$/;
const ONE_LINE = [/^4 .* (oben|unten)$/, /^5a .* (oben|unten)$/];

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
    for (const halves of ONE_LINE) settleSharedLine(runs.filter((r) => halves.test(r.source_name)));
    const upper = runs.find((r) => /^5b .* oben$/.test(r.source_name));
    const lower = runs.find((r) => /^5b .* unten$/.test(r.source_name));
    if (upper && lower && upper.status !== 'open' && upper.status !== lower.status) upper.status = 'unknown';
    return items;
  },
};

export default adapter;
