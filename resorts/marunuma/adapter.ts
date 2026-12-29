import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://www.marunuma.jp/winter/status/ (Japanese): tables of the lifts, the courses and the snow park, each with a
// column for today (本日) and one for tomorrow. The remarks have a lift's hours, or 営業前 when it hasn't opened this season.
// Nothing on the page says when it was updated.

const STATES: Record<string, State> = {
  ...Object.fromEntries(['◯', '○', '〇'].map((c) => [c, { status: 'open' as const }])),
  '△': { status: 'closed', basis: 'on hold' }, // 見合わせ中 in the page's legend
  '×': { status: 'closed' },
};

/** English names, from OpenStreetMap. */
const NAMES: Record<string, string> = { 日光白根山ロープウェイ: 'Nikkoshiranesan Ropeway' };

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('marunuma: missing "official" response');
    const $ = load(raw.official);
    const read = (kind: 'lift' | 'run', heading: string) =>
      $('table')
        .toArray()
        .flatMap((table) => {
          const [head = [], ...rows] = $(table).find('tr').toArray().map((tr) => $(tr).children('th, td').toArray().map((c) => clean($(c).text())));
          const [name, today, remarks] = [heading, '本日', '備考'].map((h) => head.findIndex((cell) => cell.startsWith(h))) as [number, number, number];
          if (name < 0 || today < 0) return [];
          return rows.map((row): SourceItem => {
            const [mark, remark] = [row[today] ?? '', row[remarks] ?? ''];
            const state = STATES[mark] ?? { status: 'unknown' };
            const hours = kind === 'lift' && state.status === 'open' ? hoursOf(remark) : undefined;
            return { kind, source_name: NAMES[row[name]!] ?? row[name]!, ...state, raw_status: `${mark} ${remark}`.trim(), ...(hours ? { hours } : {}) };
          });
        });
    return [...withStates(read('lift', 'リフト名'), 'marunuma: lifts'), ...withStates(read('run', 'コース名'), 'marunuma: courses')];
  },
};

export default adapter;
