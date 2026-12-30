import { intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed behind the ski map on galtuer.com (see _shared/intermaps.ts).
//
// The numbers of 10a and 12a are written "10 a" and "12 a"; 12 and 12a have different statuses. The ski routes 1 to 4 have
// the same numbers as pistes, so those get their feed id added.
export default intermapsAdapter({
  cleanTitle: (title) => title.replace(/^(\d+) ([a-z])(?= )/, '$1$2'),
  splitRepeats: true,
});
