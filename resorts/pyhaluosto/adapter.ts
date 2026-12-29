import { panoraamaAdapter, type PanoraamaMap } from '../_shared/panoraama.ts';

// Source: the data files of the slope maps of Pyhä (https://www.pyha.fi) and Luosto (https://www.luosto.fi), two fells about
// 20 km apart that share a lift pass; see _shared/panoraama.ts. Both number their slopes from 1 and their lifts from A.
//
// Left out: rows without a number or with "#", which are Pyhä's huts, hotels, walking and touring routes and bike trail.
const map = (file: string, sector: string): PanoraamaMap => ({
  base: `${file}_scripti`,
  today: { run: `${file}_ri`, lift: `${file}_hi` },
  prefix: 'hs',
  run: '_ri',
  lift: '_hi',
  sector,
  idPrefix: `${file}-`,
  liftNumbers: true,
  numberRepeatedNames: true,
  skip: ({ number }) => !/\w/.test(number),
});

export default panoraamaAdapter('pyhaluosto', [map('pyha', 'Pyhä'), map('luosto', 'Luosto')]);
