import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDss } from '../_shared/opendatahub-dss.ts';

// Without Alpe Lusia (sector 67): see ../lusia. The two buses between them have no sector.
const SECTORS = {
  '62': 'San Pellegrino / Falcade',
};

const adapter: StatusAdapter = {
  parse: (raw) => parseDss(raw.dss, 'sanpellegrino', { kinds: ['run', 'lift'], sectors: SECTORS, matchByNumber: true }),
};

export default adapter;
