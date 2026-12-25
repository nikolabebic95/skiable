import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDss } from '../_shared/opendatahub-dss.ts';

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

const adapter: StatusAdapter = {
  parse: (raw) => parseDss(raw.dss, 'dreizinnen', { kinds: ['run', 'lift'], sectors: SECTORS, matchByNumber: true }),
};

export default adapter;
