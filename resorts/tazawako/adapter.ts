import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://www.tazawako-ski.com/ (Japanese): the front page has the lifts (○ or ✕, then the hours or "準備中")
// and the courses with their grooming. Staff update it in the morning, and the page says when. The upper and lower half of
// a course can have rows of their own.

const LIFT_STATES: Record<string, State> = {
  '○': { status: 'open' },
  '✕': { status: 'closed' },
  '×': { status: 'closed' },
};

/** The page was only seen with the first two; the others say plainly whether the course can be skied. */
const RUN_STATES: Record<string, State> = {
  本日圧雪: { status: 'open' }, // groomed today; the page's text says the same courses are open
  準備中: { status: 'closed' },
  滑走可: { status: 'open' },
  滑走可能: { status: 'open' },
  一部滑走可: { status: 'open', basis: 'partly open' },
  一部滑走可能: { status: 'open', basis: 'partly open' },
  滑走不可: { status: 'closed' },
  クローズ: { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('tazawako: missing "official" response');
  return load(raw.official);
}

/** "2026 12/29 (火) 06:31更新" */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{4}) (\d{1,2})\/(\d{1,2}) \(.\) (\d{1,2}):(\d{2})更新/.exec(clean($('.box01_text').first().text()));
  if (!m) return undefined;
  const [month, day, hour] = m.slice(2, 5).map((n) => n.padStart(2, '0'));
  return `${m[1]}-${month}-${day}T${hour}:${m[5]}:00`;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const lifts = $('.box01_c01, .box01_c02')
      .toArray()
      .map((el): SourceItem => {
        const [name, mark, text] = ['.box01_c_l', '.box01_c_c', '.box01_c_r'].map((s) => clean($(el).find(s).text()));
        const hours = hoursOf(text!);
        return { kind: 'lift', source_name: name!, ...(LIFT_STATES[mark!] ?? { status: 'unknown' }), raw_status: `${mark} ${text}`.trim(), ...(hours ? { hours } : {}) };
      });
    const runs = $('.box01_inner02_box01_contents, .box01_inner02_box02_contents')
      .toArray()
      .map((el): SourceItem => {
        const [name, text] = ['l', 'r'].map((side) => clean($(el).find(`[class$="_contents_${side}"]`).text()));
        return { kind: 'run', source_name: name!, ...(RUN_STATES[text!.replace(/^※/, '')] ?? { status: 'unknown' }), ...(text ? { raw_status: text } : {}) };
      });
    return onlyFromToday([...withStates(lifts, 'tazawako: lifts'), ...withStates(runs, 'tazawako: courses')], changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;