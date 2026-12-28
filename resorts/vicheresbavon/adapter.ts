import { infosnowAdapter } from '../_shared/infosnow.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { onChampex } from '../champex/adapter.ts';
import { onLaFouly } from '../lafouly/adapter.ts';

// One map has the lifts and runs of Vichères-Bavon, Bourg-Saint-Pierre, Champex and La Fouly, whose numbers repeat.
// Anything that isn't Champex's or La Fouly's comes here, so a new item is noticed.
const { parse } = infosnowAdapter({ infosnow: { key: 'id', skip: (item) => onChampex(item) || onLaFouly(item) } });

// The map's change time is always a few seconds ago, even when nothing changed, so it isn't used.
export default { parse } satisfies StatusAdapter;
