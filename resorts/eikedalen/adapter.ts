import { fnuggAdapter } from '../_shared/fnugg.ts';
import { unknownWhenDifferent } from '../_shared/shared-line.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

/** Two lifts beside each other, and nothing says which line on the map is 1 and which 2. */
const TWINS = /^Tvillingtrekk [12]$/;

const feed = fnuggAdapter(23);

export default {
  ...feed,
  parse(...args: Parameters<typeof feed.parse>) {
    const items = feed.parse(...args);
    unknownWhenDifferent(items.filter((i) => i.kind === 'lift' && TWINS.test(i.source_name)));
    return items;
  },
} satisfies StatusAdapter;
