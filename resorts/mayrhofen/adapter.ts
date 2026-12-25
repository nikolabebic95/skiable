import { intermapsAdapter } from '../_shared/intermaps.ts';

export default intermapsAdapter({
  splitRepeats: true,
  // Two lifts are both called "Babylift"; the feed id keeps them apart in matching.yaml.
  liftNumber: (title, item) => (title === 'Babylift' ? item.id : undefined),
});
