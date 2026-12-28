import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

export default vailResortsAdapter({
  strictFeed: true,
  // It runs until the evening; the runs don't keep those hours.
  noRunHours: /^Highlands Gondola$/,
});
