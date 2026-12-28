import { intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts). Runs are titled with just their number, and several share one
// (6, 17, 17a and 20 at different difficulties), so those carry their feed id ("6 R_102052"). So do the drag lift and
// the chairlift that are both called Glocknerblick.

export default intermapsAdapter({
  liftNumber: (title, it) => (title === 'Glocknerblick' ? it.id : undefined),
  splitRepeats: true,
});
