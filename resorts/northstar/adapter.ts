import { unknownWhenDifferent } from '../_shared/shared-line.ts';
import { vailResortsAdapter } from '../_shared/vail-resorts.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

/** Four carpets at mid-mountain, which have other names on the map. */
const CARPETS = /^(Hemlock|Jeffrey Pines|Juniper|Sugar Pine) Carpet$/;

const site = vailResortsAdapter({
  // It runs until the evening; the runs don't keep those hours.
  noRunHours: /^Highlands Gondola$/,
});

export default {
  ...site,
  parse(...args: Parameters<typeof site.parse>) {
    const items = site.parse(...args);
    unknownWhenDifferent(items.filter((i) => i.kind === 'lift' && CARPETS.test(i.source_name)));
    return items;
  },
} satisfies StatusAdapter;
