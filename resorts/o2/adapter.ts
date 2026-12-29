import { load } from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, withStates } from '../_shared/japanese-pages.ts';

// Source: https://www.o2resort.com/SKI/slopeOpen.jsp (Korean): a table with the slopes and, below them, the half pipe, the
// sledging hill and the park, and next to it one with only their states (day and night), as pictures, in the same order.
// The daytime state is read. No date, and no lifts.

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('o2: missing "official" response');
    const $ = load(raw.official);
    const rows = $('.skiLeftBox tr:has(td)').toArray();
    const states = $('.skiRightBox tr:has(td)').toArray();
    if (rows.length !== states.length) throw new Error(`o2: ${rows.length} slopes but ${states.length} states`);
    const items = rows.flatMap((el, i): SourceItem[] => {
      // "드림1 (DREAM1)"; the facilities have no English name.
      const name = /\(([A-Z]+ ?\d*)\)/.exec(clean($(el).text()))?.[1];
      if (!name) return [];
      const picture = $(states[i]).children('td').first().find('img').attr('src')?.split('/').pop() ?? '';
      const status: ItemStatus = picture === 'icon_slope_open.jpg' ? 'open' : picture === 'icon_slope_closed.jpg' ? 'closed' : 'unknown';
      return [{ kind: 'run', source_name: name, status, raw_status: picture }];
    });
    return withStates(items, 'o2: slopes');
  },

  /** "주간(오전) 09:00~13:00 - (오후) 12:30~16:30 - 야간 18:00~21:30": the morning and afternoon tickets make up the day. */
  hours(raw) {
    const m = /주간\(오전\) (\d{2}:\d{2})~\d{2}:\d{2} - \(오후\) \d{2}:\d{2}~(\d{2}:\d{2})/.exec(clean(load(raw.official ?? '')('.commentList').text()));
    return m ? [{ opens: m[1], closes: m[2] }] : [];
  },
};

export default adapter;
