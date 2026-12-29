// Les 7 Laux: the list its status page embeds from infomontagne.les7laux.com (server-rendered). A .poi-group for the lifts
// and one for the runs each have a section.sector per sector, named in its h3, with a table row per item: the name in
// .poi-title, the hours in .hours, and the state either as a second class of .state or as a sign: a .trail-closed-sign
// picture, whether open or closed, with the state at the start of its alt text.
//
// States:
//   the "Ouvert" sign, state-open -> open; the "Fermé" sign, state-closed, state-close -> closed
//   state-forecast ("Ouverture prévue": planned, also what is shown at night), state-delayed -> closed
//   state-out_of_period ("Hors période") -> closed
//   state-undef ("Non renseigné") and any other -> unknown
//
// The page has no time of the last change.
import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

const STATUS: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  close: { status: 'closed' },
  forecast: { status: 'closed', basis: 'planned to open' },
  delayed: { status: 'closed', basis: 'opening delayed' },
  out_of_period: { status: 'closed', basis: 'out of season' },
};
const SIGN: Record<string, string> = { Ouvert: 'open', Fermé: 'closed' };
/** The other sectors are the snowpark, freeride, fun trails, cross-country and other activities. */
const ALPINE = new Set(['Prapoutel', 'Pipay', 'Pleynet']);

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('7laux: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const section of $('.poi-group .sector').toArray()) {
      const sector = clean($(section).find('h3').text());
      if (!ALPINE.has(sector)) continue;
      const kind = $(section).closest('.poi-group').attr('data-kind') === 'lifts' ? 'lift' : 'run';
      for (const row of $(section).find('tbody tr').toArray()) {
        const source_name = clean($(row).find('.poi-title').text());
        if (!source_name) continue;
        const state = $(row).find('.state');
        const sign = $(row).find('.trail-closed-sign').attr('alt')?.split(' — ')[0].trim();
        const code = sign !== undefined ? (SIGN[sign] ?? '') : (/(?:^|\s)state-(\S+)/.exec(state.attr('class') ?? '')?.[1] ?? '');
        const hours = parseTimeRange($(row).find('.hours').text());
        items.push({
          kind,
          source_name,
          ...(STATUS[code] ?? { status: 'unknown' }),
          raw_status: sign ?? clean(state.contents().not('[aria-hidden]').text()),
          sector,
          ...(hours && { hours }),
        });
      }
    }
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`7laux: no ${kind}s with a state on the page`);
    }
    return items;
  },
};

export default adapter;
