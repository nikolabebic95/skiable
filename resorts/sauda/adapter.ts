import { fnuggAdapter } from '../_shared/fnugg.ts';

// Fnugg's weekly hours have every weekday as closed, but the resort's own hours list many weekdays as open.
export default fnuggAdapter(89, { doubtClosed: true });
