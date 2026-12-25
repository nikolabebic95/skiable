import { infosnowAdapter } from '../_shared/infosnow.ts';

// Both maps number their pistes from 1 and letter their lifts from A.
export default infosnowAdapter({
  corvatsch: { key: 'id', sector: () => 'Corvatsch-Furtschellas' },
  diavolezza: { key: 'id', sector: () => 'Diavolezza-Lagalb' },
});
