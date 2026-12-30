import { infosnowAdapter } from '../_shared/infosnow.ts';

// The resort's own map. Its lifts and pistes are on the Adelboden-Lenk map too, with the same ids, but this one has its own date.
// Its race pistes (23) and the Auto-Jump (19) are on our map too, but not the children's park.
export default infosnowAdapter({
  infosnow: { runSymbols: ['19', '23'], skip: (i) => i.name.startsWith('SnowKidsPark') },
});
