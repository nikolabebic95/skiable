import { intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the interactive map on stubaier-gletscher.com
// (https://winter.intermaps.com/stubaier_gletscher). It covers only the Stubai Glacier: pistes 1-29 and the ski
// routes 34-40. Run titles start with the piste number, which is the OSM `ref`; lifts have no numbers.

const RUN_NUMBER = /^(\d{1,3}[a-z]?)\s+(?=\S)/i;

export default intermapsAdapter({
  runNumber: (title) => RUN_NUMBER.exec(title)?.[1],
  liftNumber: (_title, it) => it.number?.trim(),
  nonSki: /toboggan|rodel|cross-country|ski trails|loipe|hiking|winterwander|touring|race track|fun park|snow ?park/i,
});
