import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

export default vailResortsAdapter({
  // "Earl's Express #38": Vail's own lift numbers, which OpenStreetMap has as refs.
  liftNumber: /#(\d+)$/,
});
