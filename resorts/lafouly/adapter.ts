import { infosnowAdapter, type InfosnowItem } from '../_shared/infosnow.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

// One map has the lifts and runs of Vichères-Bavon, Champex and La Fouly, whose numbers repeat. These are La Fouly's.
const ITEMS = new Set([
  ...'11058 11059 11060 11348'.split(' '), // lifts
  ...'11086 11087 11088_1 11089 11090_1 11091 11093 11094_1 11095 11096 11097 11098 11099_1'.split(' '), // runs
]);

export const onLaFouly = ({ id }: InfosnowItem) => ITEMS.has(id);

const { parse } = infosnowAdapter({ infosnow: { key: 'id', skip: (item) => !onLaFouly(item) } });

// The map's change time is always a few seconds ago, even when nothing changed, so it isn't used.
export default { parse } satisfies StatusAdapter;
