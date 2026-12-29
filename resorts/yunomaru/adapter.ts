import { load } from 'cheerio';
import type { ItemKind, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://yunomaru.co.jp/gerende/ (Japanese): a card per course and per lift with its state, and the time staff last
// changed them.

const STATES: Record<string, State> = {
  滑走可: { status: 'open' },
  運行中: { status: 'open' },
  滑走不可: { status: 'closed' },
  運休: { status: 'closed' },
};

/** English names from OpenStreetMap, which doesn't have the others. */
const ENGLISH: Record<string, string> = {
  第1ゲレンデA: 'No. 1 Slope A',
  第1ゲレンデB: 'No. 1 Slope B',
  第2ゲレンデ: 'No. 2 Slope',
  第3ゲレンデ: 'No. 3 Slope',
  第4ゲレンデ: 'No. 4 Slope',
  第5ゲレンデ: 'No. 5 Slope',
  第6ゲレンデ: 'No. 6 Slope',
  ラビットコース: 'Rabbit Course',
  第5ゲレンデスノーパーク: 'Snow Park',
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('yunomaru: missing "official" response');
  return load(raw.official);
}

/** "2026年12月29日 09:06" */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{4})年(\d{1,2})月(\d{1,2})日 (\d{1,2}):(\d{2})/.exec(clean($('.ysl-updated strong').first().text()));
  if (!m) return undefined;
  const [month, day, hour] = m.slice(2, 5).map((n) => n.padStart(2, '0'));
  return `${m[1]}-${month}-${day}T${hour}:${m[5]}:00`;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const read = (heading: string, kind: ItemKind) => {
      const panel = $('.ysl-front-panel').filter((_, el) => clean($(el).find('.ysl-panel-heading span').first().text()) === heading);
      const items = panel.find('.ysl-status-card').toArray().map((el): SourceItem => {
        const name = clean($(el).find('.ysl-status-card-title').text());
        const text = clean($(el).find('.ysl-badge span').last().text());
        return { kind, source_name: ENGLISH[name] ?? name, ...(STATES[text] ?? { status: 'unknown' }), raw_status: text };
      });
      return withStates(items, `yunomaru: ${heading}`);
    };
    return onlyFromToday([...read('LIFT STATUS', 'lift'), ...read('COURSE STATUS', 'run')], changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
