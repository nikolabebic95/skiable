import { mtnPowderAdapter } from '../_shared/mtnpowder.ts';

/** The areas on the Alpine Meadows side; the rest are on the Palisades (Olympic Valley) side. */
const ALPINE = new Set(['Summit Peak', 'Scott/Lakeview Peak', 'Sherwood Bowl']);

export default mtnPowderAdapter({ mountain: (area) => (ALPINE.has(area) ? 'Alpine' : 'Palisades') });
