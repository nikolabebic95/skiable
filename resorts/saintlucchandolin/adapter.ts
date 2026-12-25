import { infosnowAdapter } from '../_shared/infosnow.ts';

// The numbers on our map are those of hiking routes along the pistes, not of the pistes.
export default infosnowAdapter({ infosnow: { key: 'id' } });
