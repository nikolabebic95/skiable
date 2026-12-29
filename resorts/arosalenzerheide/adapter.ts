// Arosa Lenzerheide: the winter sports report (server-rendered), one page for both sides. #lifts-2 and #slopes-2 are the two
// lists; in each, an h6 names the side (Arosa, Lenzerheide) and a row holds up to three items, each with an .anlagen-status
// and its name. A lift also has its hours, and a list of its runs that only repeats the slopes.
//
// Below them are the snow parks (#funpark-19-2) and the children's areas (#funpark-24-2), read as runs and as lifts: a
// children's area is mostly its carpets. Parpan's also has a run on the map, so it counts as both. A page without these two
// is fine.
//
// Status mapping: anlagen-status--open -> open; --closed and --vorbereitung (in preparation) -> closed; else unknown.
//
// Runs lead with their piste number, used as source_id, except a number listed twice (46 is Crestas and Skischul-Piste).
// "Last descent" is when the last cabin goes down, so it isn't used as the last ascent.
import * as cheerio from 'cheerio';
import type { Hours, ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

const STATUS: Record<string, ItemStatus> = { open: 'open', closed: 'closed', vorbereitung: 'closed' };
const LISTS: { kind: ItemKind; list: string; name: string; optional?: boolean; only?: RegExp }[] = [
  { kind: 'lift', list: '#lifts-2', name: '.facilities__name' },
  { kind: 'run', list: '#slopes-2', name: '.arrange-sizeFill' },
  { kind: 'run', list: '#funpark-19-2', name: '.arrange-sizeFill', optional: true },
  { kind: 'lift', list: '#funpark-24-2', name: '.arrange-sizeFill', optional: true },
  { kind: 'run', list: '#funpark-24-2', name: '.arrange-sizeFill', optional: true, only: /Parpan/ },
];

const clean = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

const page = (raw: RawResponses) => {
  if (!raw.official) throw new Error('arosalenzerheide: missing raw response "official"');
  return cheerio.load(raw.official);
};

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = page(raw);
    const items = LISTS.flatMap(({ kind, list, name, optional, only }) => {
      const found = $(`${list} .anlagen-row > div`).toArray().map((cell): SourceItem => {
        // The lift itself comes first; its runs follow in a block of their own.
        const own = $(cell).children().first();
        const label = clean(own.find(name).first().text());
        if (!label) throw new Error(`arosalenzerheide: a ${kind} without a name`);
        const numbered = kind === 'run' ? /^(\d+[a-z]?) (.+)$/.exec(label) : null;
        const state = /anlagen-status--(\S+)/.exec(own.find('.anlagen-status').first().attr('class') ?? '')?.[1] ?? '';
        const hours: Hours | undefined = own.find('.facilities__opening-times').toArray()
          .map((e) => /^Operating Hours: (.+)$/.exec(clean($(e).text()))?.[1]).filter(Boolean).map(parseTimeRange)[0];
        return {
          kind,
          source_name: numbered ? numbered[2] : label,
          ...(numbered ? { source_id: numbered[1] } : {}),
          status: STATUS[state] ?? 'unknown',
          raw_status: state,
          sector: clean($(cell).parent().prevAll('h6').first().text()),
          ...(hours ? { hours } : {}),
        };
      });
      if (!found.length && !optional) throw new Error(`arosalenzerheide: no ${kind}s on the page`);
      return only ? found.filter((i) => only.test(i.source_name)) : found;
    });
    const uses = new Map<string, number>();
    for (const { source_id } of items) if (source_id) uses.set(source_id, (uses.get(source_id) ?? 0) + 1);
    return items.map(({ source_id, ...item }) => {
      if (!source_id) return item;
      return uses.get(source_id) === 1 ? { ...item, source_id } : { ...item, source_name: `${source_id} ${item.source_name}` };
    });
  },
  sourceChangedAt(raw) {
    const m = /Last update: (\d{2})\.(\d{2})\.(\d{4}), (\d{2}:\d{2})/.exec(clean(page(raw)('.weather__last-update').text()));
    return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:00` : undefined;
  },
};

export default adapter;
