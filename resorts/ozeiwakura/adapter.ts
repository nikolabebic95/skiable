import { load } from 'cheerio';
import type { ItemKind, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';
import { inRecentYear } from '../_shared/yearless.ts';

// Source: https://www.oze-iwakura.co.jp/ski/slopeguide/today/ (Japanese): tables of courses, lifts and restaurants, each
// row with a symbol and a remark for today and then the same for tomorrow, which isn't read. The triangle means another
// thing for lifts than for courses: the legend is in the picture of the course map (準備中 and 一部規制中).

const LIFT_STATES: Record<string, State> = {
  '◯': { status: 'open' },
  '△': { status: 'closed', basis: 'being prepared to open' },
  '✕': { status: 'closed' },
};

const RUN_STATES: Record<string, State> = {
  '◯': { status: 'open' },
  '△': { status: 'open', basis: 'partly open' },
  '✕': { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('ozeiwakura: missing "official" response');
  return load(raw.official);
}

/** "12/29 07:02 更新" */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d{2}) ?更新/.exec(clean($('p.update').text()));
  return m ? inRecentYear(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])) : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const rows = (kind: ItemKind, heading: string, states: Record<string, State>) =>
      withStates(
        $('.status-block')
          .filter((_, el) => clean($(el).find('h2').text()) === heading)
          .find('tbody tr')
          .toArray()
          .map((el): SourceItem => {
            const now = $(el).children('td').first();
            const text = clean(now.find('.mark').text());
            const hours = kind === 'lift' ? hoursOf(now.find('.remark').text()) : undefined;
            return {
              kind,
              // "リーゼンコース(非圧雪コース)": not groomed
              source_name: clean($(el).children('th').text()).replace(/ ?\(非圧雪コース\)$/, ''),
              ...(states[text] ?? { status: 'unknown' }),
              raw_status: text,
              ...(hours ? { hours } : {}),
            };
          }),
        `ozeiwakura: ${kind}s`,
      );
    const items = [...rows('lift', '運行リフト', LIFT_STATES), ...rows('run', '滑走可能コース', RUN_STATES)];
    return onlyFromToday(items, changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
