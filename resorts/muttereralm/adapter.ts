import { intermapsAdapter } from '../_shared/intermaps.ts';
import { unknownWhenDifferent } from '../_shared/shared-line.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

/** Each is an upper part and a valley part that are one line on the map. */
const ONE_LINE = [/^1a?$/, /^5a?$/];

const feed = intermapsAdapter();

export default {
  ...feed,
  // The feed's date doesn't move every day: on 2026-12-31 it was from the 28th, while the states were those on the resort's website.
  sourceChangedAt: undefined,
  parse(...args: Parameters<typeof feed.parse>) {
    const items = feed.parse(...args);
    for (const parts of ONE_LINE) unknownWhenDifferent(items.filter((i) => i.kind === 'run' && parts.test(i.source_id ?? '')));
    return items;
  },
} satisfies StatusAdapter;
