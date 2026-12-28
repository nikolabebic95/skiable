// Saint-Lary's snow report, https://www.saintlary.com/hiver/infos-pratiques/infos-neige/ (server-rendered). One .snowflake-card
// per sector has a list of runs (li with a data-color) and a list of lifts (li without), each with a .title and a .status.
//
// The state is the class of .status: open ("Ouverte") -> open; closed ("Fermée") and prepare ("En préparation", being
// prepared; also what an item becomes after its last hour) -> closed; else unknown.
//
// Each sector's "open/total" agrees with its list and so does the overall one. The totals per colour don't: they also count what
// is being prepared. The page has no time of the last change.
import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  prepare: { status: 'closed', basis: 'being prepared' },
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export default {
  parse(raw, { id }) {
    if (!raw.official) throw new Error(`${id}: missing raw response "official"`);
    const $ = cheerio.load(raw.official);
    const items = $('.snowflake-sector-single li.item')
      .toArray()
      .map((el): SourceItem => {
        const state = $(el).find('.status');
        const code = (state.attr('class') ?? '').replace('status', '').trim();
        const hours = parseTimeRange($(el).find('.horaires').text());
        return {
          kind: $(el).attr('data-color') ? 'run' : 'lift',
          // The lifts' names end in a full stop.
          source_name: clean($(el).find('.title').text()).replace(/\.$/, ''),
          ...(STATES[code] ?? { status: 'unknown' }),
          raw_status: clean(state.text()),
          sector: clean($(el).closest('.snowflake-sector-single').find('.sector-name').text()),
          ...(hours && { hours }),
        };
      });
    if (items.some((i) => !i.source_name)) throw new Error(`${id}: an item without a name on the page`);
    for (const kind of ['run', 'lift'] as const) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`${id}: no ${kind}s with a state on the page`);
    }
    return items;
  },
} satisfies StatusAdapter;
