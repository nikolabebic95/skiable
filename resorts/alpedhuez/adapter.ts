// Alpe d'Huez: ATEN's opening list for the whole Grand Domaine (server-rendered). #zoneAll has every item once, the other
// zones repeat them per sector. In it, a table.secteurListDetail per item, whose id starts with tableREMONTEE_ (lifts),
// tablePISTE_ (pistes) or tableLIAISON_ (links between stations, skipped): a picture for the type or colour, #name,
// .plagesheures with the hours, and .defaultColorEM with the state.
//
// The list of pistes also has walks, cross-country loops, ski touring routes, snowparks and sledging. Only the downhill
// pistes have a plain colour as their picture (v.png, b.png, r.png, n.png), so the rest is left out, like the alpine coaster.
//
// Status mapping: "Ouvert" -> open; "Fermé", "Fermé jusqu'à demain" (done for the day) and "Hors période d'exploitation"
// (out of season) -> closed; else unknown.
import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const PISTE_PICTURE = /^[vbrn]\.png$/;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const statusOf = (text: string): ItemStatus => {
  if (text === 'Ouvert') return 'open';
  return text === 'Fermé' || text === "Fermé jusqu'à demain" || text === "Hors période d'exploitation" ? 'closed' : 'unknown';
};

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.aten) throw new Error('alpedhuez: missing raw response "aten"');
    const $ = cheerio.load(raw.aten);
    const items: SourceItem[] = [];
    for (const el of $('#zoneAll table.secteurListDetail').toArray()) {
      const list = /^table([A-Z]+)_/.exec($(el).attr('id') ?? '')?.[1];
      const picture = ($(el).find('#img img').attr('src') ?? '').split('/').pop()!;
      const kind = list === 'REMONTEE' && picture !== 'luge.png' ? 'lift' : list === 'PISTE' && PISTE_PICTURE.test(picture) ? 'run' : undefined;
      const source_name = clean($(el).find('#name').text());
      if (!kind || !source_name) continue;
      const raw_status = clean($(el).find('.defaultColorEM').text()).replace(/’/g, "'");
      const hours = /^(\d\d:\d\d) - (\d\d:\d\d)$/.exec(clean($(el).find('.plagesheures').text()));
      items.push({
        kind,
        source_name,
        status: statusOf(raw_status),
        raw_status,
        ...(hours ? { hours: { opens: hours[1], closes: hours[2] } } : {}),
      });
    }
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`alpedhuez: no ${kind}s on the page`);
    }
    return items;
  },
};

export default adapter;
