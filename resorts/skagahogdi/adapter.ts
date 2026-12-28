// Its weekly hours on Fnugg say closed on weekdays, also in the holidays, when it does open: on 2026-12-21 it announced
// there that it's open every day between Christmas and New Year.
import { fnuggAdapter } from '../_shared/fnugg.ts';

export default fnuggAdapter(27, { doubtClosed: true });
