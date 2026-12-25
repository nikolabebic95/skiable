import { fieldNumber, intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the interactive map on ischgl.com
// (https://winter.intermaps.com/silvretta_arena). It covers both sides of the border: Ischgl and Samnaun.
//
// Ids: lift titles start with the official number ("A1 Silvrettabahn"), which is the OSM `ref`. Run numbers come from the
// number field, because the title of 13a says 13. The practice slopes have "SP" there and a new ski route "SR", which
// aren't numbers. 1, 7a, 34, 40a, 41 and 42 are each two runs, often a piste and a ski route with different statuses.

const RUN_NUMBER = /^\d{1,3}[a-z]?$/i;
const LIFT_NUMBER = /^([A-Z]\d{1,2})\s/;

export default intermapsAdapter({
  runNumber: (_title, it) => RUN_NUMBER.exec(fieldNumber(it))?.[0],
  liftNumber: (title) => LIFT_NUMBER.exec(title)?.[1],
  splitRepeats: true,
});
