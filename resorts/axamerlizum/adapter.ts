import { intermapsAdapter } from '../_shared/intermaps.ts';

// The feed has the ski route from the Axamer Kögele twice, once without a status; mergeSegments keeps the one with a status.
export default intermapsAdapter({
  skip: (title) => title === 'Sonnenlift Axams',
  mergeSegments: true,
});
