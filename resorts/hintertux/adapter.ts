import { intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the Hintertux Glacier interactive map
// (https://winter.intermaps.com/hintertuxer_gletscher). It covers the glacier only; Rastkogel, Eggalm and
// Penken are in the separate Ski- & Gletscherwelt Zillertal 3000 map.
//
// Ids: runs start with their piste number ("11a Kaserereck"; some are just the number, e.g. "14"). 2, 3, 6,
// 9 and 13 are each several runs, which get the feed id added ("6 R_74863"). Lifts have none.

export default intermapsAdapter({
  nonSki: /toboggan|rodel|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun park/i,
  splitRepeats: true,
});
