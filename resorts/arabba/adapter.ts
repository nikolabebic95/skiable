import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { parseValgardenaLifts } from '../_shared/valgardena-it.ts';

// Arabba's own site (arabba.it) only embeds the Dolomiti Superski status widget, which is Cloudflare-blocked for our
// user agent. The Val Gardena tourism board's all-valleys lift page lists Arabba's and the Marmolada's lifts too
// (see ../_shared/valgardena-it.ts), fetched once per run together with Val Gardena's.
// No source publishes Arabba's slopes in fetchable form; its runs come from the hand-transcribed schedule.yaml.

const adapter: StatusAdapter = {
  parse(raw) {
    const lifts = parseValgardenaLifts(raw.lifts, ['Arabba', 'Marmolada'], 'arabba');
    if (lifts.length === 0) throw new Error('arabba: parsed 0 lifts; expected > 0');
    return lifts;
  },
};

export default adapter;
