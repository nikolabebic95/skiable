import { load } from 'cheerio';
import type { ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://x-jam.jp/ (Japanese), the front page of X-JAM Takaifuji, which lists the lifts and courses of Yomase
// Onsen on the same mountain too. Both are under the headings LIFT and COURSE, one block per area, with a legend above.
// The two areas have lifts with the same names, so the area is part of the id. The parks under PARK aren't read.

const AREAS = [
  { id: 'takaifuji', sector: 'X-JAM Takaifuji' },
  { id: 'yomase', sector: 'Yomase Onsen' },
];
const STATES: Record<ItemKind, Record<string, State>> = {
  lift: { 〇: { status: 'open' }, '△': { status: 'closed', basis: 'on hold' }, '✕': { status: 'closed' } },
  run: { 〇: { status: 'open' }, '△': { status: 'closed', basis: 'reserved for a group' }, '✕': { status: 'closed' } },
};

/** "本日のゲレンデ情報 2026.12.29 07:14更新" */
function updated($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{4})\.(\d{1,2})\.(\d{1,2}) (\d{1,2}):(\d{2})/.exec(clean($('p.update').first().text()));
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    if (!raw.official) throw new Error('mtkosha: missing "official" response');
    const $ = load(raw.official);
    const section = (kind: ItemKind, heading: string, row: string, name: string, state: string): SourceItem[] => {
      const blocks = $('h2').filter((_, el) => clean($(el).text()) === heading).first().nextUntil('h2', '.slopes_inner').toArray();
      if (blocks.length !== AREAS.length) throw new Error(`mtkosha: ${blocks.length} areas under ${heading}`);
      return blocks.flatMap((block, i) => {
        const { id, sector } = AREAS[i];
        const items = $(block)
          .find(row)
          .toArray()
          .map((el): SourceItem => {
            const text = clean($(el).find(state).text());
            const label = clean($(el).find(name).addBack(name).contents().not('p, span').text());
            return { kind, source_id: `${id}-${label}`, source_name: label, ...(STATES[kind][text] ?? { status: 'unknown' }), raw_status: text, sector };
          });
        return withStates(items, `mtkosha: ${sector} ${kind}s`);
      });
    };
    const lifts = section('lift', 'LIFT', '.flex-item:not(.flex-title)', '.flex-item', 'p');
    const runs = section('run', 'COURSE', '[class^="level"]', 'p', 'span');
    return onlyFromToday([...lifts, ...runs], updated($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => updated(load(raw.official ?? '')),
};

export default adapter;
