import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the resort's "Lifte & Pisten" page (server-rendered), https://nordkette.com/lifte-pisten/
// Its lists "Lifte", "Pisten" and "Skirouten" are div.livedata-item, each with a headline and one div.livedata-list-item per
// row: an icon or number, a name and a status in words. Only "geschlossen" has been seen so far (2026-12-31, at night), so any
// wording that isn't clearly open or closed is unknown.

const STATUS: Record<string, ItemStatus> = { geöffnet: 'open', offen: 'open', geschlossen: 'closed' };
const KIND: Record<string, SourceItem['kind']> = { Lifte: 'lift', Pisten: 'run', Skirouten: 'run' };

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('nordkette: missing "official" response');
    const $ = cheerio.load(raw.official);
    const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
    const items: SourceItem[] = [];
    $('.livedata-item').each((_, list) => {
      const kind = KIND[clean($(list).find('.livedata-headline').first().text())];
      if (!kind) return;
      $(list).find('.livedata-list-item').each((_, row) => {
        const name = clean($(row).find('.livedata-list-item-name').text());
        if (!name) return;
        const state = clean($(row).find('.livedata-list-item-status-text').text());
        const number = /^\d+$/.exec(clean($(row).find('.livedata-list-item-icon').text()))?.[0];
        items.push({
          kind,
          source_name: number ? `${number} ${name}` : name,
          status: STATUS[state.toLowerCase()] ?? 'unknown',
          raw_status: state,
        });
      });
    });
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`nordkette: no ${kind}s on the page; page structure changed?`);
    }
    return items;
  },
};

export default adapter;
