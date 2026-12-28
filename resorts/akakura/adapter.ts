import { load } from 'cheerio';
import type { ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://akakura-ski.com/gelande/ (Japanese): one table with the lifts (name, planned hours, state, note) and
// then the courses (name, level, state, note), and the time of the last update above it. This is Akakura Onsen only:
// Akakura Kanko next to it doesn't publish states.

const STATES: Record<string, State> = {
  '○': { status: 'open' },
  '△': { status: 'open', basis: 'partly open' },
  '×': { status: 'closed' },
};

/** "UPDATE:2026/12/28 14:20" as "2026-12-28T14:20:00", in Japanese time. */
function updated(html: string): string | undefined {
  const m = /(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(clean(load(html)('h3.update').text()));
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    if (!raw.onsen) throw new Error('akakura: missing "onsen" response');
    const $ = load(raw.onsen);
    const items = $('table.main tr:has(td.title)')
      .toArray()
      .flatMap((el): SourceItem[] => {
        const cells = $(el).children('td');
        const [, number, name] = /^(\d+)\)\s*(.+)$/.exec(clean(cells.eq(0).text())) ?? [];
        // The last course is the children's snow park.
        if (!name || /スノーパーク/.test(name)) return [];
        const kind: ItemKind = cells.eq(0).hasClass('lift') ? 'lift' : 'run';
        const text = clean(cells.eq(2).text());
        const hours = kind === 'lift' ? hoursOf(cells.eq(1).text()) : undefined;
        return [{ kind, source_id: number, source_name: name, ...(STATES[text] ?? { status: 'unknown' }), raw_status: text, ...(hours ? { hours } : {}) }];
      });
    const known = (['lift', 'run'] as const).flatMap((kind) => withStates(items.filter((i) => i.kind === kind), `akakura: ${kind}s`));
    return onlyFromToday(known, updated(raw.onsen)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => updated(raw.onsen ?? ''),
};

export default adapter;
