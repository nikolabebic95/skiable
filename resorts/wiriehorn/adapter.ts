import { infosnowAdapter } from '../_shared/infosnow.ts';
import { isGrimmialp } from '../grimmialp/adapter.ts';

// Infosnow's Diemtigtal map. Everything on it that isn't Grimmialp's is here, so nothing falls between the two: Wiriehorn (lifts A to D,
// pistes 1 to 11 and 30 to 32) and the small Springenboden (lifts l, m and n, pistes 21 to 24 and those at the children's lifts).
export default infosnowAdapter({
  infosnow: {
    skip: isGrimmialp,
    sector: ({ number = '' }) => (/^([lmn]|2\d|)$/.test(number) ? 'Springenboden' : 'Wiriehorn'),
  },
});
