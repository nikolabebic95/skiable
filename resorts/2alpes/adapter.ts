// Les 2 Alpes: the list its status page embeds from live.aten-altitude.com (server-rendered). Each sector is a .zone named
// in .zoneTitle2, with its lifts in .zoneRemontee and its runs in .zonePiste: a .secteurDetail each, with the name, the
// hours in .plagesheures, and the state as an icon, statuts/<letter>.png. The page has an XML version too, but that one
// also lists items the page hides.
//
// States, by the page's own legend:
//   o Ouvert -> open; f Fermé -> closed; p Ouverture décalée (opening late) -> closed;
//   m Fermeture momentanée -> closed; n Fermée pour la nuit -> closed; else unknown
//
// "Mise à jour" on the page moves every few minutes even when no state does, so it isn't used as the time of a change.
import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

const STATUS: Record<string, { status: ItemStatus; raw_status: string; basis?: string }> = {
  o: { status: 'open', raw_status: 'Ouvert' },
  f: { status: 'closed', raw_status: 'Fermé' },
  p: { status: 'closed', raw_status: 'Ouverture décalée', basis: 'opening delayed' },
  m: { status: 'closed', raw_status: 'Fermeture momentanée', basis: 'closed for the moment' },
  n: { status: 'closed', raw_status: 'Fermée pour la nuit', basis: 'closed for the night' },
};
/** The snowpark and fun zones, and walks and ski touring. */
const NOT_ALPINE = new Set(['Ludique', 'Piéton / Ski de rando']);
/** Listed among the lifts, but it isn't one: the ice cave. */
const NOT_A_LIFT = 'vide';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const icon = (src?: string) => /([^/]*)\.png$/.exec(src ?? '')?.[1] ?? '';

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('2alpes: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const zone of $('.zone').toArray()) {
      const sector = clean($(zone).find('.zoneTitle2').contents().first().text());
      if (NOT_ALPINE.has(sector)) continue;
      for (const [list, kind] of [['.zoneRemontee', 'lift'], ['.zonePiste', 'run']] as const) {
        for (const el of $(zone).find(`${list} .secteurDetail`).toArray()) {
          const source_name = clean($(el).find('.secteurDetailTitle').text());
          if (!source_name || icon($(el).find('.secteurDetail2 img').attr('src')) === NOT_A_LIFT) continue;
          const code = icon($(el).find('.secteurDetail3 img').attr('src'));
          const hours = parseTimeRange($(el).find('.plagesheures').text());
          items.push({
            kind,
            source_name,
            ...(STATUS[code] ?? { status: 'unknown', raw_status: code }),
            sector,
            ...(hours && { hours }),
          });
        }
      }
    }
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`2alpes: no ${kind}s with a state on the page`);
    }
    return items;
  },
};

export default adapter;
