import { fieldNumber, intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the interactive map on silvretta-montafon.at
// (https://winter.intermaps.com/silvretta_montafon). It covers Hochjoch and Nova.
//
// It also lists Kristberg, a separate operator's small area above Silbertal that the official lift and slope lists leave
// out. Those items are dropped: their pistes 1-5 would otherwise be taken for Hochjoch's.
//
// Ids: run numbers come from the number field ("35" for the title "R35"); ski routes are R1-R66. Lifts have none.
// 20a, 20d, 21, 30, 40, 42, 46 and 60b are each two stretches of different difficulty, 20a with different statuses.
//
// The feed has its cross tracks as points of interest. Race Cross is the one that is a run in OpenStreetMap.

const RUN_NUMBER = /^R?\d{1,3}[a-z]?$/i;
const KRISTBERG = /kristberg|^sattel drag lift|silbis|^1 lang ried|^3 skiroute bis|^4 skiroute sattel|^skiweg-piste/i;

export default intermapsAdapter({
  runNumber: (_title, it) => RUN_NUMBER.exec(fieldNumber(it))?.[0],
  skip: (title) => KRISTBERG.test(title),
  splitRepeats: true,
  runPois: /^Race Cross$/,
});
