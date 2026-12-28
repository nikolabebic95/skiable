import { infosnowAdapter, type InfosnowItem } from '../_shared/infosnow.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

// One map has the lifts and runs of Vichères-Bavon, Champex and La Fouly, whose numbers repeat. These are Champex's.
const ITEMS = new Set([
  ...'11053 11054 11055 11056'.split(' '), // lifts
  ...'11079 11080 11081 11082_1 11083 11084 11085 14182 14183 14184 1532484'.split(' '), // runs
]);

export const onChampex = ({ id }: InfosnowItem) => ITEMS.has(id);

const { parse } = infosnowAdapter({ infosnow: { key: 'id', skip: (item) => !onChampex(item) } });

// The map's change time is always a few seconds ago, even when nothing changed, so it isn't used.
export default { parse } satisfies StatusAdapter;
