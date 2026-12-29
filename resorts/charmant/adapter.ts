import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://charmant-hiuchi.jp/ (Japanese). The front page has three parts that staff update separately, each with its
// own time: today's bulletin with the lift hours, a table with the lifts and tables with the courses. The lift table can be
// weeks behind (in December it still said "being prepared", from before the season), so the newer of the bulletin and that
// table counts. The powder areas have no state column and aren't read.

const STATES: Record<string, State> = {
  '○': { status: 'open' },
  '〇': { status: 'open' },
  '△': { status: 'open', basis: 'partly open' },
  '✕': { status: 'closed' },
  '×': { status: 'closed' },
};

type Page = ReturnType<typeof load>;

function page(raw: RawResponses): Page {
  if (!raw.official) throw new Error('charmant: missing "official" response');
  return load(raw.official);
}

/** "2026/12/28 08:04 更新" */
function bulletinTime($: Page): string | undefined {
  const m = /(\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2}) 更新/.exec(clean($('#todays_info .day_area').text()));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:00` : undefined;
}

/** "2026-12-28 14:53:30" */
function tableTime($: Page, tab: string): string | undefined {
  const m = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/.exec(clean($(`${tab} time.update_time`).first().text()));
  return m ? `${m[1]}T${m[2]}` : undefined;
}

/** Name, mark and text of each row of the tables with a 状況 (state) column. */
function rows($: Page, tab: string) {
  return $(`${tab} table`)
    .toArray()
    .flatMap((table) => {
      const [head, ...rest] = $(table)
        .find('tr')
        .toArray()
        .map((tr) => $(tr).children('th, td').toArray().map((cell) => clean($(cell).text())));
      const state = head?.indexOf('状況') ?? -1;
      return state < 0 ? [] : rest.map((cells) => ({ name: cells[0]!, mark: cells[state] ?? '', text: cells[state + 1] ?? '' }));
    });
}

/** "第一クワッドリフト" in the table is "第1クワッドリフト" in the bulletin. */
const liftName = (s: string) => s.replace(/第([一二三])/, (_, n: string) => `第${'一二三'.indexOf(n) + 1}`);

function lifts($: Page, today: string | undefined): SourceItem[] {
  const [bulletin, table] = [bulletinTime($), tableTime($, '#lift_content')];
  const listed = rows($, '#lift_content').map((r) => ({ ...r, name: liftName(r.name) }));
  if (table && (!bulletin || table > bulletin)) {
    const items = listed.map(({ name, mark, text }): SourceItem => ({ kind: 'lift', source_name: name, ...(STATES[mark] ?? { status: 'unknown' }), raw_status: `${mark} ${text}`.trim() }));
    return onlyFromToday(items, table.slice(0, 10), today);
  }
  // "《第1クワッドリフト》 8:30〜16:00<br>《第2ペアリフト》 8:30〜16:15"
  const items = [...clean($('#todays_info .small_font').text()).matchAll(/《([^》]+)》([^《]*)/g)].map((m): SourceItem => {
    const [name, text] = [clean(m[1]), clean(m[2])];
    const base = { kind: 'lift' as const, source_name: name, raw_status: text };
    if (/運休|見合わせ|運行しません|運行しておりません/.test(text)) return { ...base, status: 'closed' };
    const hours = hoursOf(text);
    if (!hours) return { ...base, status: 'unknown' };
    // The bulletin repeats the usual hours of a lift that the table says isn't running at all.
    if (listed.some((r) => r.name === name && r.text === '運行しておりません')) return { ...base, status: 'unknown', basis: 'the page contradicts itself' };
    return { ...base, status: 'open', hours };
  });
  if (!items.length) throw new Error('charmant: no lifts in the bulletin');
  return onlyFromToday(items, bulletin?.slice(0, 10), today);
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const runs = rows($, '#course_content').map(({ name, mark }): SourceItem => ({ kind: 'run', source_name: name, ...(STATES[mark] ?? { status: 'unknown' }), raw_status: mark }));
    return [...lifts($, today), ...onlyFromToday(withStates(runs, 'charmant: courses'), tableTime($, '#course_content')?.slice(0, 10), today)];
  },

  sourceChangedAt(raw) {
    const $ = page(raw);
    return [bulletinTime($), tableTime($, '#course_content'), tableTime($, '#lift_content')].filter((t) => t !== undefined).sort().at(-1);
  },
};

export default adapter;