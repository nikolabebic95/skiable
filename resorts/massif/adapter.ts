import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.lemassif.com/fr/montagne/hiver/remontees-pistes-et-damage. One row per lift, and one per trail in a
// collapsible list per sector. Grooming is a separate mark. The page doesn't say when it was last updated, and its
// Last-Modified header is only when the page was rendered.

const STATES: Record<string, ItemStatus> = { Ouvert: 'open', Fermé: 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('massif: missing "official" response');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    $('.node--type-lift, .node--type-trail').each((_, el) => {
      const row = $(el);
      const name = clean(row.find('.title .m-t-0').text());
      if (!name) return;
      const state = clean(row.find('.status').text());
      const sector = clean(row.closest('details').children('summary').text());
      items.push({
        kind: row.hasClass('node--type-lift') ? 'lift' : 'run',
        source_name: name,
        status: STATES[state] ?? 'unknown',
        raw_status: state,
        ...(sector ? { sector } : {}),
      });
    });
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`massif: no ${kind}s on the page`);
    }
    return items;
  },
};

export default adapter;
