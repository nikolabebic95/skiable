import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { hoursOf } from '../_shared/powdr.ts';

// Source: https://killington.com/lifts-and-trails-status. One row per lift, with its hours, and one per trail, by area.
// The page starts with a list of all lifts, and lists each one again in its area. The "Updated" time on it is the snow
// depth's; the lifts and trails have none.

// The states the page can filter by: Open, On Hold, Expected and Closed.
const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  hold: { status: 'closed', basis: 'on hold' },
  expected: { status: 'unknown', basis: 'expected, but not reported open yet' },
};

/** Parts of a trail that share a line in OpenStreetMap; all are unknown when they disagree. */
const NOT_SEPARATE = [
  /^Bear Trax - /, /^Bittersweet - /, /^Chute - /, /^Cruise Control - /, /^Downdraft - /, /^Great Eastern - /,
  /^Great Northern - (Upper|Middle)$/, /^High Road - /, /^Needles Eye - (Middle|Lower)$/, /^Northbrook Trail - /,
  /^Ovation - (Headwall|Middle)$/, /^Skye Hawk - /, /^Superstar - /, /^Wildfire - /,
];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('killington: missing "official" response');
    const $ = cheerio.load(raw.official);
    $('svg, button.item-notes-toggle').remove();
    const items: SourceItem[] = [];
    const lifts = new Map<string, SourceItem>();
    $('.lift-row, .trail-row').each((_, el) => {
      const row = $(el);
      const lift = row.hasClass('lift-row');
      const type = row.attr('data-type');
      if (type === 'uphill_trail') return; // routes for walking up
      const name = clean(row.find(lift ? '.lift-name' : '.trail-name').text());
      if (!name) return;
      const state = row.attr(lift ? 'data-lift-status' : 'data-trail-status') ?? '';
      const hours = lift ? hoursOf(clean(row.find('.lift-hours').text())) : undefined; // a closed lift can have "12am – 12am"
      const sector = clean(row.closest('.area-section').find('.area-title').text());
      const item: SourceItem = {
        kind: lift ? 'lift' : 'run',
        source_name: name,
        // Two parks have the same name as a trail
        ...(type === 'terrain_park_trail' ? { source_id: `park: ${name}` } : {}),
        ...(STATES[state] ?? { status: 'unknown' }),
        raw_status: state,
        ...(sector ? { sector } : {}),
        ...(hours ? { hours } : {}),
      };
      if (!lift) items.push(item);
      else if (!lifts.get(name)?.sector) lifts.set(name, item);
    });
    if (!lifts.size || !items.length) throw new Error(`killington: ${lifts.size} lifts and ${items.length} trails on the page`);
    for (const part of NOT_SEPARATE) {
      const parts = items.filter((i) => part.test(i.source_name));
      if (new Set(parts.map((i) => i.status)).size > 1) for (const i of parts) i.status = 'unknown';
    }
    return [...items, ...lifts.values()];
  },
};

export default adapter;
