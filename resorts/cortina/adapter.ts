import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDss } from '../_shared/opendatahub-dss.ts';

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

const adapter: StatusAdapter = {
  parse: (raw) => parseDss(raw.dss, 'cortina', { kinds: ['run', 'lift'], sectors: SECTORS, matchByNumber: true }),
};

export default adapter;
