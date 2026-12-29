// Le Grand Massif: the opening lists of grand-massif.com (https://www.grand-massif.com/infos-ouverture-pistes/), which
// the page loads as HTML, a request per station. The source key is the station's id there.
//
// A .TracksInfos-sector per sector, named in .TracksInfos-sector--name, with a .TracksInfos-list each for `lifts` and
// `trails`. Of `activities` only the parks, boardercrosses, fun zones and stadiums are runs; the rest (walks, sledding)
// and `interconnections` are left out. In an .TracksInfos-item: --name with the colour or the kind of lift as a second
// class, --type for activities, --status, --desc with a note, --time with a lift's hours.
//
// States: Ouvert -> open; Fermé -> closed; Prévision (planned; the page's own totals count it as open) -> closed; any
// other -> unknown. What a note reserves for sledding, racing, training or ski school isn't open to everyone -> closed.
import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

const STATUS: Record<string, { status: ItemStatus; basis?: string }> = {
  Ouvert: { status: 'open' },
  Fermé: { status: 'closed' },
  Prévision: { status: 'closed', basis: 'planned to open' },
};
const STATIONS: Record<string, string> = {
  flaine: 'Flaine',
  carroz: 'Les Carroz',
  morillon: 'Morillon',
  samoens: 'Samoëns',
  sixt: 'Sixt',
};
const LISTS: [string, SourceItem['kind']][] = [['lifts', 'lift'], ['trails', 'run'], ['activities', 'run']];
const PARK = /^(snowpark|boardercross|zone ludique)$/i;
const RESERVED = /r[ée]serv.*(luge|comp[ée]tition|entra[iî]nement|ski club|esf)/i;
const PARTLY = /jusqu.{1,3} ?(la )?balise/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function stateOf(text: string, note: string): { status: ItemStatus; basis?: string } {
  const state = STATUS[text] ?? { status: 'unknown' };
  if (state.status !== 'unknown' && RESERVED.test(note)) return { status: 'closed', basis: 'not open to everyone' };
  return state.status === 'open' && PARTLY.test(note) ? { status: 'open', basis: 'partly open' } : state;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const items: SourceItem[] = [];
    for (const [key, station] of Object.entries(STATIONS)) {
      if (!raw[key]) throw new Error(`grandmassif: missing "${key}" response`);
      const $ = cheerio.load(raw[key]);
      const before = items.length;
      for (const [list, kind] of LISTS) {
        for (const el of $(`.TracksInfos-list.${list} .TracksInfos-item`).toArray()) {
          const source_name = clean($(el).find('.TracksInfos-item--name').text());
          if (!source_name) continue;
          if (list === 'activities' && !PARK.test(clean($(el).find('.TracksInfos-item--type').text())) && !/^stade /i.test(source_name)) continue;
          const raw_status = clean($(el).find('.TracksInfos-item--status').text());
          const hours = parseTimeRange(clean($(el).find('.TracksInfos-item--time').text()));
          items.push({
            kind,
            source_name,
            ...stateOf(raw_status, clean($(el).find('.TracksInfos-item--desc').text())),
            raw_status,
            sector: station,
            ...(hours && { hours }),
          });
        }
      }
      for (const kind of ['lift', 'run'] as const) {
        if (!items.slice(before).some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`grandmassif: no ${kind}s with a state for ${station}`);
      }
    }
    // Stations share a few names.
    return items.map((item) =>
      items.some((o) => o !== item && o.kind === item.kind && o.source_name === item.source_name) ? { ...item, source_name: `${item.source_name} (${item.sector})` } : item,
    );
  },
};

export default adapter;
