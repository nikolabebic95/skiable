import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

export default vailResortsAdapter({
  strictFeed: true,
  // It links the two base areas, for longer than the lifts to the runs are open.
  noRunHours: /^Over Easy Gondola$/,
});
