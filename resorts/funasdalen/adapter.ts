import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://funasdalen.se/pa-plats/, a WordPress page with a .lift-row per lift and a .slope-row per slope. The
// HTML of every row has the words for all states ("Öppen", "Stängd", "Abonnerad"); data-status says which one counts:
//   open     -> open
//   closed   -> closed
//   reserved -> closed ("Abonnerad": hired by a group)
// "4 av 5 öppna" above the lists is a placeholder in the HTML too. The page doesn't say when it was updated.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(code: string): ItemStatus {
  if (code === 'open') return 'open';
  return code === 'closed' || code === 'reserved' ? 'closed' : 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('funasdalen: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const row of $('.lift-row, .slope-row').toArray()) {
      const state = $(row).find('.lift-status-value, .slope-status-value').attr('data-status') ?? '';
      // A lift's row has its name in bold, a slope's its number and its name.
      const name = clean($(row).find('strong').last().text());
      if (name) items.push({ kind: $(row).hasClass('lift-row') ? 'lift' : 'run', source_name: name, status: mapStatus(state), raw_status: state });
    }
    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (!lifts || !runs) throw new Error(`funasdalen: unrecognised page structure (parsed ${lifts} lifts, ${runs} runs)`);
    return items;
  },
};

export default adapter;
