import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.orsagronklitt.se/skidaakning/utfoersaakning/lift-piststatus/, with a box per slope and per lift:
//   <div class="slopestatus …"><div class="bglight-blue"> <span class="mx-2">Barnbacken</span> <i class="fal fa-check …">
//   <div class="col-12"><div class="bglight-blue"> <span>Barnliften:</span> <i class="fal fa-times …">
// fa-check -> open, fa-times -> closed. The page's "uppdaterad" times are of the last change, which can be long ago in
// a steady week, so they aren't used as a sign that the page is stuck.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export default {
  parse(raw) {
    if (!raw.official) throw new Error('orsa: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items = $('.bglight-blue')
      .toArray()
      .flatMap((el): SourceItem[] => {
        const icon = /\bfa-(check|times)\b/.exec($(el).find('i').attr('class') ?? '')?.[1];
        const kind = $(el).parent().hasClass('slopestatus') ? 'run' : 'lift';
        const name = clean((kind === 'run' ? $(el).find('.mx-2') : $(el).children('span')).first().text()).replace(/:$/, '');
        const status: ItemStatus = icon === 'check' ? 'open' : icon === 'times' ? 'closed' : 'unknown';
        return name ? [{ kind, source_name: name, status, ...(icon ? { raw_status: icon } : {}) }] : [];
      });
    for (const kind of ['lift', 'run']) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`orsa: no ${kind}s with a state on the page`);
    }
    return items;
  },
} satisfies StatusAdapter;
