import { fnuggAdapter } from '../_shared/fnugg.ts';
import { unknownWhenDifferent } from '../_shared/shared-line.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

/** Each is two sections of a run whose place on the map nothing says; the map has only one of the two for 13. */
const TWINS = [/^5[ab]$/, /^13[ab]$/];

const feed = fnuggAdapter(12);

export default {
  ...feed,
  parse(...args: Parameters<typeof feed.parse>) {
    const items = feed.parse(...args);
    for (const twins of TWINS) unknownWhenDifferent(items.filter((i) => i.kind === 'run' && twins.test(i.source_id ?? '')));
    return items;
  },
} satisfies StatusAdapter;
