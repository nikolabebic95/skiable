import { fieldNumber, intermapsAdapter, type IntermapsItem } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind Sölden's interactive ski map
// (https://winter.intermaps.com/soelden). It covers Gaislachkogl, Giggijoch and the Rettenbach and
// Tiefenbach glaciers.
//
// Lift numbers (A10, C30, E66, ...) are the same as the OSM `ref`s. Piste numbers come from the title
// ("Piste Nr. 22a") and `popup.number`; they disagree on two pistes (title "Piste Nr. 22a" / number "22",
// title "Piste Nr. 19" / number "19a"), so when one extends the other the more specific one wins.
//
// Lift sector: the feed has none; the first letter of the lift number follows soelden.com's own
// grouping on its live status page: A/B Gaislachkogl (incl. village lifts), C/D Giggijoch, E Glacier.

const RUN_NUMBER = /^\d{1,3}[a-z]?$/i;
const TITLE_NUMBER = /\bNr\.\s*(\d{1,3}[a-z]?)$/i;
const LIFT_NUMBER = /^[A-Z]\d{2}$/;
const LIFT_SECTORS: Record<string, string> = { A: 'Gaislachkogl', B: 'Gaislachkogl', C: 'Giggijoch', D: 'Giggijoch', E: 'Glacier' };

function runNumber(title: string, it: IntermapsItem): string | undefined {
  const number = fieldNumber(it);
  const fromTitle = TITLE_NUMBER.exec(title)?.[1];
  const fromNumber = RUN_NUMBER.test(number) ? number : undefined;
  if (fromTitle && fromNumber) return fromNumber.length > fromTitle.length && fromNumber.startsWith(fromTitle) ? fromNumber : fromTitle;
  return fromTitle ?? fromNumber;
}

export default intermapsAdapter({
  runNumber,
  liftNumber: (_title, it) => {
    const number = fieldNumber(it);
    return LIFT_NUMBER.test(number) ? number : undefined;
  },
  nonSki: /toboggan|rodel|sledding|coaster|cross-country|loipe|hiking|winterwander|touring|fun park|snow ?park/i,
  sector: (kind, number) => (kind === 'lift' && number ? LIFT_SECTORS[number[0]] : undefined),
});
