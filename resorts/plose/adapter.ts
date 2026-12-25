import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDss } from '../_shared/opendatahub-dss.ts';

// Without Gitschberg Jochtal (sector 70): see ../gitschberg. Feldthurns has two ids.
const SECTORS = {
  '69': 'Plose',
  '72': 'Feldthurns',
  '73': 'Lüsen',
  '74': 'Villnöß',
  '1725551496': 'Terenten',
  '1725629570': 'Feldthurns',
};

const adapter: StatusAdapter = {
  parse: (raw) => parseDss(raw.dss, 'plose', { kinds: ['run', 'lift'], sectors: SECTORS, matchByNumber: true }),
};

export default adapter;
