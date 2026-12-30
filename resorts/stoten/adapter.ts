import * as cheerio from 'cheerio';
import type { ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { unknownWhenDifferent } from '../_shared/shared-line.ts';
import { inRecentYear } from '../_shared/yearless.ts';

// Source: https://www.stoten.se/backar-vader/, with slopes in #tab-1 and lifts in #tab-3 (the other tabs are cross-country
// and activities). A row is open when its own .open_cell has a check icon, and closed when that is empty.
// A slope with parts is a row without a state of its own, with a row for each part inside it; only the parts are taken,
// without the number they share. Lifts have letters, but OpenStreetMap has older ones, so they're matched by name.

const TABS: [id: string, kind: ItemKind][] = [
  ['tab-1', 'run'],
  ['tab-3', 'lift'],
];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** Lifts side by side that the map doesn't number, so nothing says which line is 1 and which is 2. */
const TWINS = [/^Trippelliften \d$/, /^Dubbelliften \d$/];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: Record<string, string>) {
  if (!raw.official) throw new Error('stoten: missing raw response "official"');
  return cheerio.load(raw.official);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = page(raw);
    const items: SourceItem[] = [];
    for (const [tab, kind] of TABS) {
      const rows = $(`#${tab} section[id^="post-"]`).toArray().map((el) => $(el));
      if (!rows.length) throw new Error(`stoten: no rows in "${tab}"`);
      for (const row of rows) {
        if (row.hasClass('has_child_rows')) continue;
        const name = clean(row.children('.name_cell').text());
        const state = row.children('.open_cell');
        if (!name || !state.length) throw new Error(`stoten: unrecognised row in "${tab}"`);
        const open = state.find('.icon-check-square').length > 0;
        const item: SourceItem = { kind, source_name: name, status: open ? 'open' : 'closed', raw_status: open ? 'check' : '' };
        if (kind === 'run' && !row.hasClass('child_row')) item.source_id = clean(row.children('.id_cell').text());
        const hours = kind === 'lift' ? parseTimeRange(row.children('div').text()) : undefined;
        if (hours) item.hours = hours;
        items.push(item);
      }
    }
    for (const twins of TWINS) unknownWhenDifferent(items.filter((i) => i.kind === 'lift' && twins.test(i.source_name)));
    return items;
  },

  // "Dagsrapport 28 December": the day of the snow report, which has no time.
  sourceChangedAt(raw) {
    const m = /Dagsrapport (\d{1,2}) ([a-zå]{3})/i.exec(clean(page(raw)('body').text()));
    const month = MONTHS.indexOf(m?.[2].toLowerCase() ?? '');
    return m && month >= 0 ? inRecentYear(month + 1, Number(m[1]), 0, 0) : undefined;
  },
};

export default adapter;
