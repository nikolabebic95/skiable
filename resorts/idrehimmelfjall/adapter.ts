import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.idrehimmelfjall.se/liftar-backar-pistkarta. Each lift and slope is a list row with its letter
// (.lift-tag) or number (.slope), its name and its state (.status-tag, "Öppen" or "Stängd"). A slope of two
// difficulties has its number twice.
// The date above the list is always today's. "Uppdaterad" below the slopes is when one last changed, which can be days
// ago while the list is right, so it isn't used as the time of the source.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(text: string): ItemStatus {
  if (text === 'Öppen') return 'open';
  return text === 'Stängd' ? 'closed' : 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('idrehimmelfjall: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const li of $('.stats-section li').toArray()) {
      const tag = $(li).find('> p .lift-tag, > p .slope').first();
      if (!tag.length) continue;
      const label = tag.parent().clone();
      label.find('.lift-tag, .slope').remove();
      const state = clean($(li).find('.status-tag').text());
      items.push({
        kind: tag.hasClass('lift-tag') ? 'lift' : 'run',
        source_id: clean(tag.text()),
        source_name: clean(label.text()),
        status: mapStatus(state),
        raw_status: state,
      });
    }
    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (!lifts || !runs) throw new Error(`idrehimmelfjall: unrecognised page structure (parsed ${lifts} lifts, ${runs} runs)`);
    return items;
  },
};

export default adapter;
