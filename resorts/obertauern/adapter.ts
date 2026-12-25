import { intermapsAdapter, titleNumber } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind Obertauern's interactive ski map
// (https://winter.intermaps.com/obertauern).
//
// Ids: lifts and slopes both start their title with the official number ("1 Zehnerkar", "14d Gamsleiten 1"). A few
// slopes come in several segments with the same title (e.g. "3e Plattenkar" twice). "Nachtskibetrieb Donnerstag"
// (Thursday night skiing) is a slope entry without a number that overlays existing runs; it's an operating schedule,
// not a run of its own, so it's dropped.

export default intermapsAdapter({
  liftNumber: titleNumber,
  nonSki: /toboggan|rodel|sledding|coaster|cross-country|ski trails|loipe|hiking|winterwander|touring|fun park|snow ?park|night ski/i,
  mergeSegments: true,
});
