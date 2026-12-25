import { mtnPowderAdapter } from '../_shared/mtnpowder.ts';

export default mtnPowderAdapter({
  // Links the village with the base area until the evening, and serves no runs.
  noRunHours: /^Cabriolet$/,
});
