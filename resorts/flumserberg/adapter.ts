import { infosnowAdapter } from '../_shared/infosnow.ts';

// The CrossPiste (75) and the FamilyRun (19) are on our map, the SnowPark isn't.
export default infosnowAdapter({
  infosnow: { runSymbols: ['19', '75'], skip: (i) => i.name.startsWith('SnowPark') },
});
