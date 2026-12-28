import { infosnowAdapter } from '../_shared/infosnow.ts';

// Several pistes share a number (four sections of 12, two of Kandahar, …), so items go by their id on the map.
export default infosnowAdapter({ infosnow: { key: 'id' } });
