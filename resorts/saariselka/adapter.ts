import { panoraamaAdapter } from '../_shared/panoraama.ts';

// Source: the data files of the slope map on https://www.skisaariselka.fi, see _shared/panoraama.ts. Most slopes are only
// called "Helppo" (easy) or "Expert", so their numbers go into the name.
//
// Left out: the toboggan runs (1 to 3) and the snowtube area (21).
export default panoraamaAdapter('saariselka', [
  {
    base: 'scripti',
    today: { run: 'ri', lift: 'hi' },
    prefix: 'hs',
    run: '_ri',
    lift: '_hi',
    liftNumbers: true,
    numberRepeatedNames: true,
    skip: ({ kind, number }) => kind === 'run' && ['1', '2', '3', '21'].includes(number),
  },
]);
