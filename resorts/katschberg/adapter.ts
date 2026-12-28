import { intermapsAdapter, titleNumber } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the Katschberg map (https://winter.intermaps.com/katschberg).
//
// Ids: runs and lifts start with their number. The number field isn't used: run 14 has "1950" there.
// The feed swaps 28 and 28a: its "28a Karabfahrt" is 28 on katschi.at, on the map and in OpenStreetMap, and its
// "28 Kar-Steilhang" is 28a. They often differ in status, so these two get no number and are matched by name.

const SWAPPED = /karabfahrt|kar-?steilhang/i;
const LETTER_NUMBER = /^([ABST]\d?)\s/;

export default intermapsAdapter({
  runNumber: (title, it) => (SWAPPED.test(title) ? undefined : (titleNumber(title, it) ?? LETTER_NUMBER.exec(title)?.[1])),
  liftNumber: titleNumber,
});
