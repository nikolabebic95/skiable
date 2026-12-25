import { dssAdapter } from '../_shared/opendatahub-dss.ts';

// Region 7's sectors, by Dolomiti Superski's skiresort_rid.
const SECTORS = {
  '32': 'Helm / Stiergarten / Rotwand',
  '33': 'Haunold',
  '35': 'Toblach',
  '36': 'Waldheim',
  '37': 'Kreuzberg',
  '38': 'Prags',
  '77': 'Padola',
};

export default dssAdapter({ where: (region) => region === '7', sectors: SECTORS });
