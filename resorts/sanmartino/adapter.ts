import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDss } from '../_shared/opendatahub-dss.ts';

const SECTORS = {
  '46': 'Passo Rolle',
  '47': 'Tognola / Ces',
  '48': 'Col Verde',
  '49': 'Prà delle Nasse',
};

const adapter: StatusAdapter = {
  parse: (raw) => parseDss(raw.dss, 'sanmartino', { kinds: ['run', 'lift'], sectors: SECTORS, matchByNumber: true }),
};

export default adapter;
