import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

export default vailResortsAdapter({
  // The gondola up from the town runs until 17:00; the runs don't keep those hours.
  noRunHours: /^BreckConnect Gondola$/,
});
