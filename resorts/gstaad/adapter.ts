import { fieldNumber, intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the map on bergbahnen-gstaad.ch
// (https://winter.intermaps.com/gstaad).
//
// It also lists Glacier 3000, a separate ski area that the official page counts separately. Those items are dropped.
//
// Ids: from the number field, "05" for run 5 and "C8" for a lift. The titles have none, and several repeat.

const GLACIER_3000 = /scex rouge|olden|cabane|d[ôo]me|tsanfleuron|quille|yeti|black wall|red run|martisberg|reusch|pierres-pointes|croisée/i;

export default intermapsAdapter({
  runNumber: (_title, it) => fieldNumber(it).replace(/^0+/, '') || undefined,
  liftNumber: (_title, it) => fieldNumber(it) || undefined,
  skip: (title) => GLACIER_3000.test(title),
});
