import { intermapsAdapter } from '../_shared/intermaps.ts';
import { unknownWhenDifferent } from '../_shared/shared-line.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

/** Each is two runs, on two lines of the map, and nothing says which is 1 and which 2. */
const TWINS = [/^Sell [12]$/, /^Leistkamm [12]$/];

const feed = intermapsAdapter({
  cleanTitle: (title) => title.replace(/^(?:Piste|Pistenverbindung|Skilift|Sesselbahn) /, ''),
});

const adapter: StatusAdapter = {
  ...feed,
  parse(raw, config) {
    const items = feed.parse(raw, config);
    for (const twins of TWINS) unknownWhenDifferent(items.filter((i) => i.kind === 'run' && twins.test(i.source_name)));
    return items;
  },
};

export default adapter;
