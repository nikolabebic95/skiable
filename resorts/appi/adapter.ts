import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, withStates, type State } from '../_shared/japanese-pages.ts';
import { inRecentYear } from '../_shared/yearless.ts';

// Source: https://www.appi.co.jp/snow-mountain-resort/info/ (Japanese). Runs are pictures on a map, whose file name ends
// in _o (open) or _c (closed); the page's legend also has "partly restricted", but no run had it when this was written.
// Lifts are in a list with their hours and a state. Two are only on the map, where the picture's ending agrees with the
// list: _s not running, _e finished for the day. Old items are left in HTML comments.

const LIFT_STATES: Record<string, State> = {
  operating: { status: 'open' },
  standby: { status: 'closed', basis: 'waiting to start' },
  closed: { status: 'closed', basis: 'temporarily stopped' },
  end: { status: 'closed', basis: 'closed for the day' },
};
const LIFT_PICTURES: Record<string, State> = { s: { status: 'closed' }, e: LIFT_STATES.end };
const RUN_PICTURES: Record<string, State> = { o: { status: 'open' }, c: { status: 'closed' } };

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('appi: missing "official" response');
  return load(raw.official);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = page(raw);
    /** The pictures on the map: number, name, and what the file name ends in. */
    const pictures = (list: string) =>
      $(`${list} > li`)
        .toArray()
        .map((el) => {
          const img = $(el).find('img');
          const file = (img.attr('src') ?? '').split('/').at(-1)!;
          return { id: /\d+$/.exec($(el).attr('id') ?? '')?.[0], name: clean(img.attr('alt')), file, ending: /_(\w+)\.\w+$/.exec(file)?.[1] ?? '' };
        });

    const onMap = pictures('ul#lift');
    const listed = $('ul.lift-list > li')
      .toArray()
      .map((el): SourceItem => {
        const [name, time] = $(el).children('div').toArray().map((div) => clean($(div).text()));
        const state = $(el).find('span').attr('class');
        const id = onMap.find((l) => l.name === name)?.id;
        const hours = hoursOf(time ?? '');
        return {
          kind: 'lift',
          ...(id ? { source_id: id } : {}),
          source_name: name ?? '',
          ...(state ? LIFT_STATES[state] ?? { status: 'unknown' } : { status: time === '-' ? 'closed' : 'unknown' }),
          raw_status: state ?? time ?? '',
          ...(hours ? { hours } : {}),
        };
      });
    const mapOnly = onMap
      .filter((l) => !listed.some((i) => i.source_name === l.name))
      .map((l): SourceItem => ({ kind: 'lift', source_id: l.id, source_name: l.name, ...(LIFT_PICTURES[l.ending] ?? { status: 'unknown' }), raw_status: l.file }));
    const runs = ['ul#course-area', 'ul#tree-run-area'].flatMap(pictures).map(
      (r): SourceItem => ({ kind: 'run', source_id: r.id, source_name: r.name, ...(RUN_PICTURES[r.ending] ?? { status: 'unknown' }), raw_status: r.file }),
    );
    return [...withStates([...listed, ...mapOnly], 'appi: lifts'), ...withStates(runs, 'appi: runs')];
  },

  /** "12月29日 04:00 更新" */
  sourceChangedAt(raw) {
    const m = /(\d{1,2})月(\d{1,2})日 (\d{1,2}):(\d{2}) 更新/.exec(clean(page(raw)('p.note').text()));
    return m ? inRecentYear(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])) : undefined;
  },
};

export default adapter;
