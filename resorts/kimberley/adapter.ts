import { rcrAdapter } from '../_shared/rcr.ts';

// The page puts today's date on the lifts, whenever they were saved.
export default rcrAdapter({ hoursNames: { OwlMagicCarpet: 'OwletteMagicCarpet' }, undatedPart: 'the lifts' });
