// The condition pages of the resorts around Takasu in Gifu: Takasu Snow Park, Dynaland, Washigatake and White Pia. Each
// has a table of lifts and tables of courses, with the columns in different places, so they're found by their headings.
// Parks, kids' areas, mogul lines and White Pia's link to Washigatake have other headings and are left out.
import { load } from 'cheerio';
import type { Hours, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from './japanese-pages.ts';

export interface Area {
  name: string;
  /** The page doesn't say when it was updated. */
  undated?: boolean;
  /** Updated in the evening, after closing, with the next day's plan. Not for a resort with night skiing, where an evening
   *  update can be about that evening. */
  plansNextDay?: boolean;
}

/** The circles are different characters from page to page. */
const STATES: Record<string, State> = {
  ...Object.fromEntries(['◯', '○', '〇'].map((c) => [c, { status: 'open' as const }])),
  '△': { status: 'open', basis: 'partly open' },
  '×': { status: 'closed' },
  '—': { status: 'closed' },
};

/** "2026-12-28 PM6:00", "2026-12-29 05:51 更新" -> "2026-12-28T18:00:00" */
export function changedAt(html: string): string | undefined {
  const m = /(\d{4}-\d{2}-\d{2}) ?(AM|PM)? ?(\d{1,2}):(\d{2})/.exec(clean(load(html)('section.date time').text()));
  if (!m) return undefined;
  const hour = m[2] ? (Number(m[3]) % 12) + (m[2] === 'PM' ? 12 : 0) : Number(m[3]);
  return `${m[1]}T${String(hour).padStart(2, '0')}:${m[4]}:00`;
}

/** The day an update is about. */
function dayOf(changed: string, area: Area): string {
  const date = new Date(`${changed.slice(0, 10)}T00:00:00Z`);
  if (area.plansNextDay && changed.slice(11) >= '17:00') date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function liftHours(text: string, notice: string): Hours | undefined {
  const hours = hoursOf(text);
  if (!hours) return undefined;
  const pause = notice.includes('休止') ? hoursOf(notice) : undefined;
  return {
    ...hours,
    ...(text.includes('上り乗車最終') ? { last_ascent: hours.closes } : {}),
    ...(pause ? { note: `closed ${pause.opens}–${pause.closes}` } : {}),
  };
}

function read(html: string, key: string, area: Area): SourceItem[] {
  const $ = load(html);
  const items = $('table')
    .toArray()
    .flatMap((table) => {
      const [head, ...rows] = $(table).find('tr').toArray().map((tr) => $(tr).children().toArray().map((c) => clean($(c).text())));
      const column = (...names: string[]) => (head ?? []).findIndex((h) => names.includes(h));
      const kind = column('リフト名') >= 0 ? 'lift' : 'run';
      const name = column('リフト名', 'コース名');
      const state = column('運行可否', '滑走状況', '滑走可否');
      if (name < 0 || state < 0) return [];
      return rows.map((row): SourceItem => {
        const time = row[column('運行時間')] ?? '';
        const hours = kind === 'lift' ? liftHours(time, row[column('お知らせ')] ?? '') : undefined;
        const known = STATES[row[state]] ?? { status: 'unknown' };
        return {
          kind,
          source_name: row[name],
          ...known,
          // "準備次第~16:30", "整備終了後~16:20"
          ...(kind === 'lift' && known.status === 'open' && /準備|整備/.test(time) ? { basis: 'starts once it is prepared' } : {}),
          raw_status: row[state],
          sector: area.name,
          source_key: key,
          ...(hours ? { hours } : {}),
        };
      });
    });
  return (['lift', 'run'] as const).flatMap((kind) => withStates(items.filter((i) => i.kind === kind), `${area.name}: ${kind}s`));
}

/** The adapter for a resort with these areas, by the key of their source, each `optional: true` in resort.yaml so that one
 *  website failing doesn't stop the other. */
export function takasuAdapter(areas: Record<string, Area>) {
  const undated = Object.values(areas).filter((a) => a.undated).map((a) => a.name);
  return {
    parse(raw, config, failed, today) {
      const problems: string[] = [];
      const items = Object.entries(areas).flatMap(([key, area]) => {
        if (!raw[key]) return [];
        try {
          const changed = area.undated ? undefined : changedAt(raw[key]);
          return onlyFromToday(read(raw[key], key, area), changed && dayOf(changed, area), today);
        } catch (e) {
          problems.push((e as Error).message);
          failed?.(key, (e as Error).message);
          return [];
        }
      });
      if (!items.length) throw new Error(`${config.id}: ${problems.join('; ') || 'no response'}`);
      return items;
    },

    /** The oldest, so that a page that isn't updated any more is noticed. */
    sourceChangedAt(raw) {
      const times = Object.entries(areas)
        .filter(([key, area]) => raw[key] && !area.undated)
        .map(([key]) => changedAt(raw[key]));
      return times.includes(undefined) ? undefined : times.sort()[0];
    },

    ...(undated.length ? { undatedPart: undated.join(', ') } : {}),
  } satisfies StatusAdapter;
}
