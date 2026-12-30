import { infosnowAdapter } from '../_shared/infosnow.ts';

// Of the timed and fun runs (23), only the Speedcheck Chli Täli is on our map.
export default infosnowAdapter({
  infosnow: { runSymbols: ['23'], skip: (i) => i.symbol === '23' && i.name !== 'Speedcheck Chli Täli' },
});
