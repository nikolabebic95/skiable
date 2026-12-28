import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://hida-nagareha.com/ski-area/ (Japanese): a table with the courses and one with the lifts, each with its
// own update time. The lifts have a closing time but no opening time, which the page only gives as text for weekdays,
// weekends and New Year, so they get no hours.

const STATES: Record<string, State> = {
  '〇': { status: 'open' },
  '○': { status: 'open' },
  '△': { status: 'open', basis: 'partly open' },
  '✕': { status: 'closed' },
  '×': { status: 'closed' },
};
const SECTIONS = { lift: '.liftCnt', run: '.courseCnt' } as const;

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('nagareha: missing "official" response');
  return load(raw.official);
}

/** "2026.12.28 17:07" */
function changedAt($: ReturnType<typeof load>, kind: SourceItem['kind']): string | undefined {
  const m = /(\d{4})\.(\d{2})\.(\d{2}) (\d{2}:\d{2})/.exec(clean($(`${SECTIONS[kind]} > .update`).text()));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    return (['lift', 'run'] as const).flatMap((kind) => {
      const items = $(`${SECTIONS[kind]} > table tr:has(dt)`)
        .toArray()
        .map((el): SourceItem => {
          const text = clean($(el).children('td').eq(1).text());
          return { kind, source_name: clean($(el).find('dt').text()), ...(STATES[text] ?? { status: 'unknown' }), raw_status: text };
        });
      return onlyFromToday(withStates(items, `nagareha: ${kind}s`), changedAt($, kind)?.slice(0, 10), today);
    });
  },

  /** The lifts', because the courses don't change every day. */
  sourceChangedAt: (raw) => changedAt(page(raw), 'lift'),
};

export default adapter;
