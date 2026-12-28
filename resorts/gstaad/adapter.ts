import { fieldNumber, intermapsAdapter } from '../_shared/intermaps.ts';
import { isGlacier3000 } from '../_shared/intermapsAreas.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the map on bergbahnen-gstaad.ch
// (https://winter.intermaps.com/gstaad).
//
// It also lists Glacier 3000, a separate ski area that the official page counts separately. Those items are dropped here and shown by resorts/glacier3000.
//
// Ids: from the number field, "05" for run 5 and "C8" for a lift. The titles have none, and several repeat.

export default intermapsAdapter({
  runNumber: (_title, it) => fieldNumber(it).replace(/^0+/, '') || undefined,
  liftNumber: (_title, it) => fieldNumber(it) || undefined,
  skip: isGlacier3000,
});
