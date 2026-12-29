import { panoraamaAdapter } from '../_shared/panoraama.ts';

// Source: the data file of the slope map on https://www.isosyote.fi/fi/avoimet-rinteet-ja-hissit, see _shared/panoraama.ts.
// This map has no files for today, and doesn't say when its data was saved.
//
// Left out: the tube carousel, lift 8.
export default panoraamaAdapter('isosyote', [
  {
    base: 'scripti',
    prefix: 'is',
    run: '_ri',
    lift: '_hi',
    liftNumbers: true,
    numberRepeatedNames: true,
    skip: ({ kind, number }) => kind === 'lift' && number === '8',
  },
]);
