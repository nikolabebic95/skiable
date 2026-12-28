import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Sources: a lift and a course page for each of the two areas, https://www.hachimantai.co.jp/winter/panorama/lift/ and
// so on (Japanese), each with one table: name, state, planned hours, remark. The course pages say when they were
// updated; the lift pages only have the time of their last edit in the metadata.

const AREAS = { panorama: 'Panorama', shimokura: 'Shimokura' };
const STATES: Record<string, State> = {
  '◯': { status: 'open' },
  '○': { status: 'open' },
  '△': { status: 'open', basis: 'partly open' },
  '-': { status: 'closed' },
};

function page(raw: RawResponses, key: string) {
  if (!raw[key]) throw new Error(`hachimantai: missing "${key}" response`);
  return load(raw[key]);
}

/** "更新日時：2026年12月28日 07:30", or else the page's last edit, which is in UTC, as Japanese time. */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /更新日時:(\d{4})年(\d{1,2})月(\d{1,2})日 (\d{1,2}):(\d{2})/.exec(clean($('main').text()));
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00`;
  const edited = Date.parse($('meta[property="article:modified_time"]').attr('content') ?? '');
  return Number.isNaN(edited) ? undefined : new Date(edited + 9 * 3_600_000).toISOString().slice(0, 19);
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const items = (area: keyof typeof AREAS, kind: SourceItem['kind']) => {
      const key = `${area}-${kind === 'lift' ? 'lifts' : 'courses'}`;
      const $ = page(raw, key);
      const rows = $('main table tr:has(> td)')
        .toArray()
        .map((el): SourceItem => {
          const [name = '', state = '', time = ''] = $(el).children().toArray().map((cell) => clean($(cell).text()));
          const hours = kind === 'lift' ? hoursOf(time) : undefined;
          return {
            kind,
            // Both areas have a 第2ペアリフト.
            source_id: `${area}-${name}`,
            source_name: name,
            ...(STATES[state] ?? { status: 'unknown' }),
            raw_status: state,
            sector: AREAS[area],
            ...(hours ? { hours } : {}),
          };
        });
      return onlyFromToday(withStates(rows, `hachimantai: ${key}`), changedAt($)?.slice(0, 10), today);
    };
    return [...items('panorama', 'lift'), ...items('shimokura', 'lift'), ...items('panorama', 'run'), ...items('shimokura', 'run')];
  },

  /** The latest of the four pages' times. */
  sourceChangedAt: (raw) =>
    Object.keys(raw)
      .map((key) => changedAt(page(raw, key)))
      .filter((t) => t !== undefined)
      .sort()
      .at(-1),
};

export default adapter;
