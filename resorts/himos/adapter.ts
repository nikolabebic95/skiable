import { panoraamaAdapter } from '../_shared/panoraama.ts';

// Source: the data files of the slope map on https://www.himos.fi, see _shared/panoraama.ts.
//
// Left out: the hill for sledges and tubes (31) and the ski touring route up (S).
export default panoraamaAdapter('himos', [
  {
    base: 'scripti',
    today: { run: 'ri', lift: 'hi' },
    prefix: 'hs',
    run: '_ri',
    lift: '_hi',
    liftNumbers: true,
    numberRepeatedNames: true,
    skip: ({ kind, number }) => kind === 'run' && ['31', 'S'].includes(number),
  },
]);
