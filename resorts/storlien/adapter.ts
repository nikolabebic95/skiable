import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.storlienhogfjallshotell.se/nedfarter-liftar.php, with a card of lifts (Liftar) and one of slopes
// (Nedfarter):
//   <li class="sl-item is-open" data-isopen="true"> <span class="sl-name">8 Slalombacken</span>
//     <span class="sl-state-text">Öppen</span>
// The numbers are those of the piste map. Two lifts share one with their longer or shorter neighbour, so only the
// slopes get theirs as an id.

const CARDS: Record<string, ItemKind> = { Liftar: 'lift', Nedfarter: 'run' };
const STATUS: Record<string, ItemStatus> = { Öppen: 'open', Stängd: 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export default {
  parse(raw) {
    if (!raw.official) throw new Error('storlien: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items = $('.sl-card')
      .toArray()
      .flatMap((card) => {
        const kind = CARDS[clean($(card).find('h2').first().text())];
        if (!kind) return [];
        return $(card)
          .find('.sl-item')
          .toArray()
          .flatMap((el): SourceItem[] => {
            const m = /^(?:(\d+) )?(.+)$/.exec(clean($(el).find('.sl-name').text()));
            if (!m) return [];
            const state = clean($(el).find('.sl-state-text').text());
            return [{ kind, ...(kind === 'run' && m[1] ? { source_id: m[1] } : {}), source_name: m[2], status: STATUS[state] ?? 'unknown', raw_status: state }];
          });
      });
    for (const kind of ['lift', 'run']) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`storlien: no ${kind}s with a state on the page`);
    }
    return items;
  },
} satisfies StatusAdapter;
