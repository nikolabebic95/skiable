import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDss } from '../_shared/opendatahub-dss.ts';

// One ski area over two of Dolomiti Superski's regions.
const SECTORS = {
  '43': 'Bellamonte',
  '67': 'Alpe Lusia',
};

const adapter: StatusAdapter = {
  parse: (raw) => parseDss(raw.dss, 'lusia', { kinds: ['run', 'lift'], sectors: SECTORS, matchByNumber: true }),
};

export default adapter;
