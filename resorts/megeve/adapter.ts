import { lumiplanAdapter } from '../_shared/lumiplan.ts';
import { derivedHours } from '../../scripts/lib/hours.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

// The gondola up from the valley and the funicular to its foot. They run into the night, long after the ski lifts.
const VALLEY = ['Saint Gervais - VILLAGE', 'OT Saint Gervais - VILLAGE'];

// The bulletin covers all of Evasion Mont-Blanc; these are the sectors of the ski area in resort.yaml.
const bulletin = lumiplanAdapter({
  sectors: [
    'Megève - ROCHEBRUNE',
    "Megève - MONT D'ARBOIS",
    'Saint Gervais - PRINCESSE',
    'Saint Gervais - SAINT-GERVAIS',
    'Saint Gervais - SAINT-NICOLAS',
    ...VALLEY,
  ],
});

export default {
  ...bulletin,
  hours(raw, config) {
    const hours = derivedHours(bulletin.parse(raw, config).filter((i) => !VALLEY.includes(i.sector!)));
    return hours ? [hours] : [];
  },
} satisfies StatusAdapter;
