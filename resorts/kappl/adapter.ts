import { intermapsAdapter } from '../_shared/intermaps.ts';
import { isKappl } from '../_shared/intermapsAreas.ts';

// Source: the Intermaps feed for Kappl and See. resorts/see shows the rest of it.
// Lift titles start with the letter on the piste map ("A Dias-Kabinenbahn").
export default intermapsAdapter({
  skip: (_title, _kind, _status, it) => !isKappl(it),
  liftNumber: (title) => /^([A-J])\s/.exec(title)?.[1],
});
