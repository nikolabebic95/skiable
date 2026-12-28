import { intermapsAdapter } from '../_shared/intermaps.ts';

export default intermapsAdapter({
  // The feed has no run numbers. Two runs are called Stafla, an easy one and a medium one.
  runNumber: (title, it) => (title === 'Stafla' ? it.id : undefined),
});
