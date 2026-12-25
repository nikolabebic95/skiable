import { fieldNumber, intermapsAdapter, type IntermapsItem } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the interactive ski map embedded on badkleinkirchheim.com's
// "Slopes & lifts" page (https://winter.intermaps.com/bad_kleinkirchheim). It covers Bad Kleinkirchheim and St. Oswald;
// its slopes include numbered ski routes and the unnumbered practice slopes.
//
// Lift and piste numbers are the same as the OSM `ref`s. The leading number of the title wins over `popup.number`, which
// disagrees on two pistes: "14 Thermenabfahrt" has number "14T" and "16/a Priedröfabfahrt" has number "16" (OSM: ref 14,
// and refs 16 / 16a). Some titles end in " *" (meaning not given in the feed); it is dropped from the name.

const TITLE_NUMBER = /^(\d{1,2}[a-z]?)(?=[\s/]|$)/i;
const NUMBER = /^\d{1,2}[a-z]?$/i;

function number(title: string, it: IntermapsItem): string | undefined {
  const field = fieldNumber(it);
  return TITLE_NUMBER.exec(title)?.[1] ?? (NUMBER.test(field) ? field : undefined);
}

export default intermapsAdapter({
  runNumber: number,
  liftNumber: number,
  nonSki: /toboggan|rodel|sledding|coaster|cross-country|loipe|ski trails|hiking|winterwander|touring|fun park|snow ?park|race track/i,
  cleanTitle: (title) => title.replace(/\s*\*$/, ''),
});
