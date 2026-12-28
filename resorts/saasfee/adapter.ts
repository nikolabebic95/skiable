import { intermapsAdapter } from '../_shared/intermaps.ts';
import { infosnowAdapter } from '../_shared/infosnow.ts';

// Two sources:
// - The valley's Intermaps feed, for Saas-Fee and Saas-Almagell.
// - Infosnow's map, for Saas-Grund and Saas-Balen. Intermaps lists them too, but on 2026-12-28 it had all their runs
//   closed while hohsaas.ch and Infosnow had the same 6 open.
//
// Saas-Fee and Saas-Grund both number their runs from 1, and OpenStreetMap has both. matching.yaml places those by hand.

/** Saas-Grund and Saas-Balen in the Intermaps feed. An item added there later shows up as unmatched. */
const isGrund = (id = ''): boolean => {
  const n = Number(id.split('_')[1]);
  return (n >= 50124 && n <= 50379) || n === 105408;
};

const intermaps = intermapsAdapter({
  // Saas-Fee has two runs 02 (one red, one black) and two runs 04.
  splitRepeats: true,
  skip: (_title, _kind, _status, it) => isGrund(it.id),
  sector: () => 'Saas-Fee and Saas-Almagell',
});
const infosnow = infosnowAdapter({ infosnow: { key: 'id', sector: () => 'Saas-Grund' } });

export default {
  ...intermaps,
  undatedPart: 'Saas-Grund',
  parse: (raw, config) => [...intermaps.parse(raw, config), ...infosnow.parse(raw, config)],
} satisfies typeof intermaps;
