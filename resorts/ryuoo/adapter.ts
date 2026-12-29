import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://ryuoo.com/winter/gelande/ (Japanese): a list of lifts with their state and a table of courses (name,
// level, length, state). Old rows are left in HTML comments. A running lift has its hours instead of a state. The page
// doesn't say when it was updated: the date at the top was still yesterday's at 07:30 in Japan while the lifts were being
// prepared, so it looks like the server's own.

const STATES: Record<string, State> = {
  運行中: { status: 'open' },
  準備中: { status: 'closed', basis: 'being prepared to open' },
  運休中: { status: 'closed' },
  open: { status: 'open' },
  closed: { status: 'closed' },
};

/** Without the number, which several courses share: "6.Aコース", "RW.ロープウェイ" */
const nameOf = (s: string) => clean(s).replace(/^(\d+|[A-Z]+)\. ?/, '');

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('ryuoo: missing "official" response');
    const $ = load(raw.official);
    const item = (kind: SourceItem['kind'], name: string, text: string): SourceItem => ({
      kind,
      source_name: name,
      ...(STATES[text] ?? { status: 'unknown' }),
      raw_status: text,
    });
    const lifts = $('.list-lift li')
      .toArray()
      // "Base Lift (ベースリフト)"
      .map((el): SourceItem => {
        const time = clean($(el).find('.b-time').text());
        const lift = item('lift', nameOf($(el).find('.b-name').text()).replace(/ ?\(.*\)$/, ''), time);
        // <span class="s-move">8:15~17:00</span>
        const hours = $(el).find('.b-time .s-move').length ? hoursOf(time) : undefined;
        return hours ? { ...lift, status: 'open', hours } : lift;
      });
    const runs = $('table.style05 tr')
      .toArray()
      .filter((el) => $(el).children('td').length > 0)
      .map((el) => item('run', nameOf($(el).children('th').text()), clean($(el).children('td').last().text())));
    return [...withStates(lifts, 'ryuoo: lifts'), ...withStates(runs, 'ryuoo: courses')];
  },
};

export default adapter;
