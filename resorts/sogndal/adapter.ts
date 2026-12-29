// On 2026-12-28 the resort was switched off on Fnugg, although its staff had updated the lifts that morning and three were
// open. Its own pages didn't say whether it was open.
import { fnuggAdapter } from '../_shared/fnugg.ts';

export default fnuggAdapter(67, { doubtClosed: true });
