import { jungfrauAdapter } from '../_shared/jungfrau.ts';

// Without Mürren-Schilthorn, which is the resort schilthorn.
export default jungfrauAdapter({
  grindelwald_wengen: { key: 'wengen', sector: 'Grindelwald-Wengen' },
  grindelwald_first: { key: 'first', sector: 'Grindelwald-First' },
});
