import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange, widest } from '../../scripts/lib/hours.ts';

// Source: https://www.skibanff.com/the-mountain/mountain-report/lifts-trails-report. One row per lift, with its hours,
// and one per trail, in a collapsible list per mountain. The page's legend has three states: Open, Closed and Standby.
// Grooming is a separate mark, and a groomed trail can still be closed. The page doesn't say when it was last updated.

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  Open: { status: 'open' },
  Closed: { status: 'closed' },
  Standby: { status: 'closed', basis: 'on standby' },
};

/** The way up from the car park and back down; it runs an hour longer than the chairs, so its hours aren't the skiing's. */
const ACCESS_LIFT = 'Gondola';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('sunshine: missing "official" response');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    $('#block-lifts-trails').find('.node--type-lift, .node--type-trail').each((_, el) => {
      const row = $(el);
      const lift = row.hasClass('node--type-lift');
      const title = row.find('.title').clone();
      title.find('.icon-level, .hours').remove();
      const name = clean(title.text());
      if (!name) return;
      const state = clean(row.find('.icon-status').text());
      const hours = lift ? parseTimeRange(row.find('.hours').text()) : undefined;
      const sector = clean(row.closest('details').children('summary').text());
      items.push({
        kind: lift ? 'lift' : 'run',
        source_name: name,
        ...(STATES[state] ?? { status: 'unknown' }),
        raw_status: state,
        ...(sector ? { sector } : {}),
        ...(hours ? { hours } : {}),
      });
    });
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`sunshine: no ${kind}s on the page`);
    }
    return items;
  },

  hours(raw, config) {
    const h = widest(adapter.parse(raw, config).filter((i) => i.kind === 'lift' && i.source_name !== ACCESS_LIFT).map((i) => i.hours));
    return h ? [h] : [];
  },
};

export default adapter;
