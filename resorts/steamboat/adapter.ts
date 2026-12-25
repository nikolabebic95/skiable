import { mtnPowderAdapter } from '../_shared/mtnpowder.ts';

export default mtnPowderAdapter({
  // Gates into the backcountry, always listed as closed; the report's own totals leave them out too.
  skipAreas: /^Boundary Access Gates$/,
});
