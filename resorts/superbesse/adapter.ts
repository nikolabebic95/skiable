import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { lumiplanAdapter } from '../_shared/lumiplan.ts';
import { canonicalName } from '../../scripts/lib/match.ts';

// Two stations on either side of the Puy Ferrand, each with its own Lumiplan bulletin: Super-Besse and Le Mont-Dore.
// The states are described in ../_shared/lumiplan.ts.
const bulletin = lumiplanAdapter();
const keyOf = (i: SourceItem) => `${i.kind}:${canonicalName(i.source_name)}`;

export default {
  parse(raw, config, failed) {
    const items: SourceItem[] = bulletin.parse({ lumiplan: raw.superbesse }, config).map((i) => ({ ...i, sector: 'Super-Besse' }));
    if (!raw.montdore) return items;
    try {
      const taken = new Set(items.map(keyOf));
      const montDore = bulletin.parse({ lumiplan: raw.montdore }, config).map((i) => ({
        ...i,
        // Both stations have a run called Lys Martagon.
        source_name: taken.has(keyOf(i)) ? `${i.source_name} (Mont-Dore)` : i.source_name,
        sector: 'Le Mont-Dore',
        source_key: 'montdore',
      }));
      return [...items, ...montDore];
    } catch (err) {
      failed?.('montdore', (err as Error).message);
      return items;
    }
  },
} satisfies StatusAdapter;
