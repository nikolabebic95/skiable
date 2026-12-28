// The snow report of Le Sauze - Super Sauze, https://www.sauze.com/ski/bulletin-neige/ (server-rendered). Every run is in the
// "all" tab, grouped by activity, and again in its sector's tab, so only the "all" tab's alpine pistes are read. The lifts are in
// the "Ouverture des remontées mécaniques" list; a second list like it has other activities (a zip line).
//
// The state is the text of .status: Ouvert -> open; Fermé, Hors période (out of season), Arrêté (stopped) and Prévision
// d'ouverture (planned, not open yet) -> closed; else unknown. An open lift also has its hours there, "(09:00 – 16:30)".
import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  ouvert: { status: 'open' },
  fermé: { status: 'closed' },
  'hors période': { status: 'closed', basis: 'out of season' },
  arrêté: { status: 'closed', basis: 'stopped' },
  "prévision d'ouverture": { status: 'closed', basis: 'planned to open' },
};

const BLOCK = '.wp-block-info-neige-station__';

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/’/g, "'").trim();

const page = (raw: RawResponses, id: string) => {
  if (!raw.official) throw new Error(`${id}: missing raw response "official"`);
  return cheerio.load(raw.official);
};

export default {
  parse(raw, { id }) {
    const $ = page(raw, id);
    const lists = {
      run: $(`${BLOCK}pistes__tab--all ${BLOCK}pistes__types--ski-alpin ${BLOCK}pistes__item`),
      lift: $(`${BLOCK}remontees`)
        .filter((_, list) => /remontées mécaniques/i.test($(list).find(`${BLOCK}remontees__title`).text()))
        .find(`${BLOCK}remontees__item`),
    };
    return (Object.keys(lists) as ItemKind[]).flatMap((kind) => {
      const items = lists[kind].toArray().map((el): SourceItem => {
        const state = $(el).find('.status');
        const raw_status = clean(state.clone().children().remove().end().text());
        const hours = parseTimeRange(state.children('.hours').text());
        return {
          kind,
          source_name: clean($(el).find('.name').text()),
          ...(STATES[raw_status.toLowerCase()] ?? { status: 'unknown' }),
          raw_status,
          ...(hours && { hours }),
        };
      });
      if (!items.length || items.some((i) => !i.source_name)) throw new Error(`${id}: no ${kind}s, or one without a name, on the page`);
      return items;
    });
  },
  sourceChangedAt(raw, { id }) {
    const m = /(\d{2})\/(\d{2})\/(\d{4})\D+(\d{1,2}):(\d{2})/.exec(page(raw, id)(`${BLOCK}heading__date`).first().text());
    return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4].padStart(2, '0')}:${m[5]}:00` : undefined;
  },
} satisfies StatusAdapter;
