import { infosnowAdapter } from '../_shared/infosnow.ts';

// Several pistes share a number (four sections of 12, two of Kandahar, …), so items go by their id on the map.
// Ski Video (5a) is a slope of its own, with the same symbol as the three snow parks.
export default infosnowAdapter({ infosnow: { key: 'id', runSymbols: ['30'], skip: (i) => i.symbol === '30' && i.name !== 'Ski Video' } });
