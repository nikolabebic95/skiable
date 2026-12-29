import { panoraamaAdapter } from '../_shared/panoraama.ts';

// Source: the data files of the slope map on https://www.ruka.fi/fi/hiihtokeskus/rinteet, see _shared/panoraama.ts.
//
// Left out: from row 44 on, the map's bike trails, sledge track, zipline and rally track; 20b, the tubing slope; and the
// Ruka Coaster, which is the only lift without a letter.
export default panoraamaAdapter('ruka', [
  {
    base: 'scripti',
    today: { run: 'ri', lift: 'hi' },
    prefix: 'hs',
    run: '_ri',
    lift: '_hi',
    liftNumbers: true,
    numberRepeatedNames: true,
    skip: ({ kind, row, number }) => (kind === 'run' ? row >= 44 || number === '20b' : !number),
  },
]);
