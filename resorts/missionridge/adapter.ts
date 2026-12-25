import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.missionridge.com/mountain-report/. One table of lifts ("Closed", "Open") and one of trails per
// chair, plus the off-piste areas and the parks. The trails' states are explained above them:
//   O = open, X = closed, PM = groomed last night, AM = groomed this morning
// A groomed trail is listed as AM or PM instead of O, so both count as open, with the grooming as the basis.

type Reading = { status: ItemStatus; basis?: string };

const TRAIL_STATES: Record<string, Reading> = {
  O: { status: 'open' },
  X: { status: 'closed' },
  AM: { status: 'open', basis: 'groomed this morning' },
  PM: { status: 'open', basis: 'groomed last night' },
};
const LIFT_STATES: Record<string, Reading> = { Open: { status: 'open' }, Closed: { status: 'closed' } };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: Record<string, string>): string {
  if (!raw.official) throw new Error('missionridge: missing "official" response');
  return raw.official;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = cheerio.load(page(raw));
    const items: SourceItem[] = [];
    const add = (kind: SourceItem['kind'], name: string, state: string, states: Record<string, Reading>, sector?: string) => {
      if (name) items.push({ kind, source_name: name, ...(states[state] ?? { status: 'unknown' }), raw_status: state, ...(sector ? { sector } : {}) });
    };
    $('table.status').each((_, table) => {
      const trails = $(table).hasClass('trail');
      const sector = trails ? clean($(table).prevAll('h4').first().text()) : undefined;
      $(table)
        .find('tr:has(td)')
        .each((_, tr) => {
          const cell = (cls: string) => clean($(tr).find(`td.${cls}`).text());
          if (trails) add('run', cell('trail'), cell('status'), TRAIL_STATES, sector);
          else add('lift', cell('title'), cell('summit'), LIFT_STATES);
        });
    });
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`missionridge: no ${kind}s on the page`);
    }
    return items;
  },

  /** "Last updated: 9:39:52, 2026-12-25", just above the lifts; the one at the top of the page is the weather's. */
  sourceChangedAt(raw) {
    const m = /Last updated:\s*(\d{1,2})(:\d{2}:\d{2}),\s*(\d{4}-\d{2}-\d{2})\s*<\/p>\s*<table class="status">/.exec(page(raw));
    return m ? `${m[3]}T${m[1].padStart(2, '0')}${m[2]}` : undefined;
  },
};

export default adapter;
