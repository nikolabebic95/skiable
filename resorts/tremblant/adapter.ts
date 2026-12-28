import { mtnPowderAdapter } from '../_shared/mtnpowder.ts';

export default mtnPowderAdapter({
  // Uphill and snowshoe routes, which the report leaves out of its own totals.
  skipAreas: /^Alpine Touring & Snowshoeing/,
  // They link the village with the base area and the casino, and serve no runs.
  noRunHours: /^(Cabriolet|Télécabine Casino Express)$/,
});
