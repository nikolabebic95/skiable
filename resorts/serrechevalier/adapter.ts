// The states behind the list on https://www.serre-chevalier.com/fr/domaine-skiable/plan-pistes-interactif. The page asks
// api.websenso.com for blocks of HTML by id; resort.yaml asks for one block of runs and one of lifts per valley, with the ids
// "<valley>/run" and "<valley>/lift". An item is a .ws-snowreport--block with a name and an opening status, which has a code
// (data-opening-status) and a French text.
//
// States seen: open "Ouvert" and closed "Fermé". The resort says that items are shown as "prévision d'ouverture" outside opening
// hours; that hasn't been seen here, but would be a plan and so closed. Anything else is unknown.
import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const VALLEYS = ['Briançon', 'Chantemerle', 'Villeneuve', 'Monêtier'];
const KINDS: ItemKind[] = ['run', 'lift'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function stateOf(code: string, text: string): { status: ItemStatus; basis?: string } {
  if (/^prévision/i.test(text)) return { status: 'closed', basis: 'planned to open' };
  if (code === 'open' && text === 'Ouvert') return { status: 'open' };
  if (code === 'closed' && text === 'Fermé') return { status: 'closed' };
  return { status: 'unknown' };
}

export default {
  parse(raw, config) {
    if (!raw.official) throw new Error(`${config.id}: missing raw response "official"`);
    const content: Record<string, string> = JSON.parse(raw.official).content ?? {};
    return VALLEYS.flatMap((sector) =>
      KINDS.flatMap((kind) => {
        const $ = cheerio.load(content[`${sector}/${kind}`] ?? '');
        const items = $('.ws-snowreport--block')
          .toArray()
          .map((block): SourceItem => {
            const state = $(block).find('.ws-snowreport--opening-status');
            const raw_status = clean(state.children('.value').text());
            return {
              kind,
              source_name: clean($(block).find('.ws-snowreport--name .value').text()),
              ...stateOf(state.attr('data-opening-status') ?? '', raw_status),
              raw_status,
              sector,
            };
          });
        if (!items.length || items.some((i) => !i.source_name)) throw new Error(`${config.id}: no ${kind}s for ${sector} in the response`);
        return items;
      }),
    );
  },
} satisfies StatusAdapter;
