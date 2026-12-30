import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { unknownWhenDifferent } from '../_shared/shared-line.ts';

// Source: the tables "Våra backar" and "Våra liftar" on the resort's website. A partly open run or lift is marked open,
// with a note. The letters of the lifts aren't used: some repeat, and they differ from the resort's own map.

const text = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw.backar);
    const items = $('tr:has(.name-row):has(.status-row)').get().map((row): SourceItem => {
      const state = $(row).find('.status-row .status');
      const status = state.hasClass('open') ? 'open' : state.hasClass('closed') ? 'closed' : 'unknown';
      const number = $(row).find('.level-row');
      return {
        kind: number.length ? 'run' : 'lift',
        source_name: text($(row).find('.name-row').text()),
        source_id: text(number.text()) || undefined,
        status,
        raw_status: [status, text($(row).find('.info-row').text())].filter(Boolean).join(': '),
      };
    });
    for (const kind of ['run', 'lift']) if (!items.some((i) => i.kind === kind)) throw new Error(`isaberg: no ${kind}s on the page`);
    // Side by side on the map without numbers, so nothing says which line is 1 and which is 2.
    unknownWhenDifferent(items.filter((i) => /Dalliftarna \d$/.test(i.source_name)));
    return items;
  },
};

export default adapter;
