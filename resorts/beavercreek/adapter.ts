import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

export default vailResortsAdapter({
  // The gondola up from Avon runs until 17:00; the runs don't keep those hours.
  noRunHours: /^Riverfront Express Gondola$/,
});
