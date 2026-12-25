import { intermapsAdapter } from '../_shared/intermaps.ts';

// Hochzillertal, Hochfügen and Spieljoch each number their runs from 1, so most numbers occur more than once.
export default intermapsAdapter({ splitRepeats: true });
