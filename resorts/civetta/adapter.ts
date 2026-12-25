import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDss } from '../_shared/opendatahub-dss.ts';

const SECTORS = {
  '51': 'Alleghe',
  '52': 'Zoldo',
  '53': 'Palafavera',
  '54': 'Selva di Cadore',
};

const adapter: StatusAdapter = {
  parse: (raw) => parseDss(raw.dss, 'civetta', { kinds: ['run', 'lift'], sectors: SECTORS, matchByNumber: true }),
};

export default adapter;
