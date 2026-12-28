import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { dssUpdatedAt, parseDss } from '../_shared/opendatahub-dss.ts';
import { parseValgardenaLifts } from '../_shared/valgardena-it.ts';

// Lifts: the Val Gardena tourism board's all-valleys lift page (see ../_shared/valgardena-it.ts), fetched once per run
// together with Val Gardena's. Runs: Open Data Hub's copy of Dolomiti Superski's list (see
// ../_shared/opendatahub-dss.ts), matched by name because piste numbers repeat in the neighbouring valleys on the map.
const adapter: StatusAdapter = {
  parse(raw) {
    const lifts = parseValgardenaLifts(raw.lifts, ['Arabba', 'Marmolada'], 'arabba');
    if (lifts.length === 0) throw new Error('arabba: parsed 0 lifts; expected > 0');
    return [...lifts, ...parseDss(raw.dss, 'arabba', { kinds: ['run'], where: (region) => region === '6', sectors: { '55': 'Arabba', '65': 'Marmolada' } })];
  },
  sourceChangedAt: (raw) => dssUpdatedAt(raw.dss),
  undatedPart: 'the lifts',
};

export default adapter;
