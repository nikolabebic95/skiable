import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://ukkohalla.fi/hiihtokeskus/rinteet/, with a column of lifts (hissit) and one of slopes (rinteet):
//   <div class="rinnetiedot__row"> <span class="rinnetiedot__number-badge …">8</span>
//     <span class="rinnetiedot__name">Perherinne</span>
//     <span class="rinnetiedot__status rinnetiedot__status--open">Avoinna</span>
//     <span class="rinnetiedot__note">Lumetuksessa 40%</span> (snow being made)
// The snow parks (parkit) are left out: this page can call them open while the site's front page counts none.

const COLUMNS: [cls: string, kind: ItemKind][] = [
  ['rinnetiedot__column--hissit', 'lift'],
  ['rinnetiedot__column--rinteet', 'run'],
];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export default {
  parse(raw) {
    if (!raw.official) throw new Error('ukkohalla: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    return COLUMNS.flatMap(([cls, kind]) => {
      const items = $(`.${cls} .rinnetiedot__row`)
        .toArray()
        .flatMap((el): SourceItem[] => {
          const name = clean($(el).find('.rinnetiedot__name').text());
          const number = clean($(el).find('.rinnetiedot__number-badge').text());
          const state = $(el).find('.rinnetiedot__status');
          const status: ItemStatus = state.hasClass('rinnetiedot__status--open') ? 'open' : state.hasClass('rinnetiedot__status--closed') ? 'closed' : 'unknown';
          return name ? [{ kind, ...(number ? { source_id: number } : {}), source_name: name, status, raw_status: clean(state.text()) }] : [];
        });
      if (!items.some((i) => i.status !== 'unknown')) throw new Error(`ukkohalla: nothing with a state in "${cls}"`);
      return items;
    });
  },
} satisfies StatusAdapter;
