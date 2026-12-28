import { panoraamaAdapter } from '../_shared/panoraama.ts';

// Source: the data files of the slope map on https://www.tahko.com, see _shared/panoraama.ts.
//
// Left out: the car park on the ice (P), the bike trails (B1 to B10) and the restaurants and other places (#).
export default panoraamaAdapter('tahko', [
  {
    base: 'scripti',
    today: { run: 'ri', lift: 'hi' },
    prefix: 'hs',
    run: '_ri',
    lift: '_hi',
    liftNumbers: true,
    numberRepeatedNames: true,
    needsClosingTime: true,
    skip: ({ kind, number }) => kind === 'run' && /^(?:P|B\d+|#)$/.test(number),
  },
]);
