import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { Hours, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.purgatory.ski/mountain/weather-conditions-webcams/, plain HTML:
//   lifts:  li.m-lift-status-<state> with the name in h3, "Hours: 9am-4pm" and the state in .m-status
//   trails: .m-lifts-and-trails > li per area (h3, "39/56 Trails Open • Hours: 9am-4pm") with li.m-filter-target
//   parks:  li.m-terrain-status-<state>, laid out like the lifts; given as runs

// The states the page can filter by.
const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  'on hold': { status: 'closed', basis: 'on hold' },
  'open as needed': { status: 'unknown', basis: 'open only as needed' },
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readState(text: string): Pick<SourceItem, 'status' | 'basis' | 'raw_status'> {
  const raw_status = clean(text);
  return { ...(STATES[raw_status.toLowerCase().replace(/-/g, ' ')] ?? { status: 'unknown' }), raw_status };
}

/** "Hours: 9am-4pm"; the shared parser needs minutes. */
function readHours(text: string): Hours | undefined {
  return parseTimeRange(/Hours:(.*)/.exec(clean(text))?.[1].replace(/(?<![\d:])(\d{1,2})\s*(?=[ap]m)/gi, '$1:00 '));
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('purgatory: missing "official" response');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];

    $('li[class*="m-lift-status-"]').each((_, li) => {
      const lift = $(li);
      const state = readState(lift.find('.m-status').last().text());
      const hours = readHours(lift.text());
      items.push({
        kind: 'lift',
        source_name: clean(lift.find('h3').first().text()),
        ...state,
        ...(state.status === 'open' && /not open to the (general )?public/i.test(clean(lift.text())) ? { status: 'closed', basis: 'open for ski school only' } : {}),
        ...(hours ? { hours } : {}),
      });
    });

    $('.m-lifts-and-trails > li').each((_, li) => {
      const area = $(li);
      const sector = clean(area.find('h3').first().text());
      const hours = readHours(area.find('.m-lifts-and-trails-meta').first().text());
      area.find('li.m-filter-target').each((_, t) => {
        items.push({
          kind: 'run',
          source_name: clean($(t).find('h4').first().text()),
          ...readState($(t).find('.m-lifts-and-trails-meta .m-status').last().text()),
          sector,
          ...(hours ? { hours } : {}),
        });
      });
    });

    if (!items.some((i) => i.kind === 'run')) throw new Error('purgatory: no runs on the page');

    $('li[class*="m-terrain-status-"]').each((_, li) => {
      const park = $(li);
      const hours = readHours(park.text());
      items.push({
        kind: 'run',
        source_name: clean(park.find('h3').first().text()),
        ...readState(park.find('.m-status').last().text()),
        sector: 'Terrain parks',
        ...(hours ? { hours } : {}),
      });
    });

    if (!items.some((i) => i.kind === 'lift')) throw new Error('purgatory: no lifts on the page');
    return items;
  },
};

export default adapter;
