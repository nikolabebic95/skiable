import { dssAdapter } from '../_shared/opendatahub-dss.ts';

// Runs and lifts from Open Data Hub's copy of Dolomiti Superski's lists (see ../_shared/opendatahub-dss.ts).
// OpenStreetMap's refs here are the official numbers, so items are matched by number.
const SECTORS = {
  '1': 'Falzarego',
  '2': 'Tofana',
  '4': 'Faloria',
  '5': 'Cristallo',
  '6': 'Misurina',
  '7': 'San Vito di Cadore',
  '8': 'Auronzo',
};

export default dssAdapter({ where: (region) => region === '1', sectors: SECTORS });
