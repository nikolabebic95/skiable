import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDss } from '../_shared/opendatahub-dss.ts';

// Region 10 also has the Plose: see ../plose.
const SECTORS = {
  '70': 'Gitschberg Jochtal',
};

const adapter: StatusAdapter = {
  parse: (raw) => parseDss(raw.dss, 'gitschberg', { kinds: ['run', 'lift'], sectors: SECTORS, matchByNumber: true }),
};

export default adapter;
