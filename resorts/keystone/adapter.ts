import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

export default vailResortsAdapter({
  // On night skiing nights it runs until 19:00, but only for the lit runs, and the feed doesn't say which those are.
  noRunHours: /^River Run Gondola$/,
});