import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

export default vailResortsAdapter({
  strictFeed: true,
  // The only lifts the feed gives hours for, and they start late and stop early; the runs get resort.yaml's hours.
  noRunHours: /^(Galaxy|Mott)$/,
});
