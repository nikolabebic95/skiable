import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: "Obratovalni časi" on visitpohorje.si. The "naprave" (lifts) and "proge" (runs) panels list each item with
// today's hours and state:
//   OBRATUJE, ODPRTA -> open; NE OBRATUJE, ZAPRTA -> closed; anything else -> unknown
// An open item whose notice limits it to a part ("Odprt le predel ...", "odprta do ...") is unknown, because we can't
// show which part.
// The page also has panels for the bike park and other activities, and the gondola appears a second time with its
// bike park hours; both are left out. Lift numbers ("101 - ...") are the operator's own.

const STATUS: Record<string, ItemStatus> = { obratuje: 'open', odprta: 'open', 'ne obratuje': 'closed', zaprta: 'closed' };

const PARTIAL = /\bodprt\S*\s+(?:le|samo|do)\s/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.status) throw new Error('mariborskopohorje: missing "status" response');
    const $ = cheerio.load(raw.status);
    const read = (panel: string, kind: ItemKind): SourceItem[] => {
      const items = $(`[data-panel="${panel}"] .vp-item .vp-row`).toArray().flatMap((el): SourceItem[] => {
        const title = clean($(el).find('strong').first().text());
        if (!title || /bike park/i.test(title)) return [];
        const state = clean($(el).find('.vp-state').text());
        const notice = clean($(el).closest('.vp-item').find('.vp-note p').text());
        const partial = STATUS[state.toLowerCase()] === 'open' && PARTIAL.test(notice);
        const status = partial ? 'unknown' : STATUS[state.toLowerCase()] ?? 'unknown';
        const raw_status = partial ? `${state}: ${notice}` : state;
        const hours = status === 'open' ? parseTimeRange($(el).find('.vp-time').text()) : undefined;
        return [{ kind, source_name: title.replace(/^\d+\s*-\s*/, ''), status, raw_status, ...(hours ? { hours } : {}) }];
      });
      if (!items.length) throw new Error(`mariborskopohorje: no items in the "${panel}" panel`);
      return items;
    };
    return [...read('proge', 'run'), ...read('naprave', 'lift')];
  },
};

export default adapter;
