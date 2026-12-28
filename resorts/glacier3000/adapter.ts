import { fieldNumber, intermapsAdapter } from '../_shared/intermaps.ts';
import { isGlacier3000 } from '../_shared/intermapsAreas.ts';

// Source: Gstaad's Intermaps feed, which also lists Glacier 3000. resorts/gstaad shows the rest of it.
export default intermapsAdapter({
  runNumber: (_title, it) => fieldNumber(it) || undefined,
  skip: (title) => !isGlacier3000(title),
});
