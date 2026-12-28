import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

export default vailResortsAdapter({
  strictFeed: true,
  // They run from early morning to evening; the runs don't keep those hours.
  noRunHours: /^(Frostwood|Skyway) Gondola$/,
});
