import { mtnPowderAdapter } from '../_shared/mtnpowder.ts';

// The uphill routes are graded like runs, so they have to be left out by area.
export default mtnPowderAdapter({ skipAreas: /^Uphill Travel$/ });
