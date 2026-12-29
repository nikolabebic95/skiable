import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://www.tateyama36.co.jp/ (Japanese): the front page has a table with the lifts of both areas and the time
// staff last changed it. It has no courses. The rows for the kids' park and for night skiing aren't read.

// The legend: 運行予定 runs once work on it is done, 見合せ中 waits for the weather or the like.
const STATES: Record<string, State> = {
  運行中: { status: 'open' },
  休止: { status: 'closed' },
  運行予定: { status: 'closed', basis: 'being prepared to open' },
  見合せ中: { status: 'closed', basis: 'on hold' },
};

/** Both areas have a "第3ペア", so the names start with the area. */
const NAMES: Record<string, string> = {
  第2ペアパラレルA線: 'No. 2 Pair A',
  第2ペアパラレルB線: 'No. 2 Pair B',
  第3ペア: 'No. 3 Pair',
  第5ペア: 'No. 5 Pair',
  第1クワッド: 'No. 1 Quad',
  ビスタクワッド: 'Vista Quad',
};

function changedAt(html: string | undefined): string | undefined {
  const m = /(\d{4})年(\d{1,2})月(\d{1,2})日 (\d{1,2}):(\d{2})/.exec(clean(load(html ?? '')('.topCourse_update').text()));
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00` : undefined;
}

const adapter: StatusAdapter = {
  sourceChangedAt: (raw) => changedAt(raw.official),
  parse(raw, _config, _failed, today) {
    if (!raw.official) throw new Error('tateyama: missing "official" response');
    const $ = load(raw.official);
    const items = $('.topCourse_table td:has(.topCourse_name)')
      .toArray()
      .map((el) => ({
        area: $(el).hasClass('-gokuraku') ? 'Gokurakuzaka' : 'Raicho Valley',
        name: clean($(el).find('.topCourse_name').text()).replace(/\s*\([^)]*\)$/, ''), // "第3ペア（中級）"
        text: clean($(el).find('.topCourse_icon_text').text()),
      }))
      .filter(({ name }) => name !== 'キッズパーク' && name !== 'ナイター')
      .map(({ area, name, text }): SourceItem => ({
        kind: 'lift',
        source_name: `${area} ${NAMES[name] ?? name}`,
        sector: area,
        ...(STATES[text] ?? { status: 'unknown' }),
        raw_status: text,
      }));
    return onlyFromToday(withStates(items, 'tateyama: lifts'), changedAt(raw.official)?.slice(0, 10), today);
  },
};

export default adapter;
