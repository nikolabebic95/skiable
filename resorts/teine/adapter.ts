import { load } from 'cheerio';
import type { ItemKind, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://sapporo-teine.com/snow/gelande-report (Japanese): a tab with the lifts (name, hours, state) and one with
// the courses (name, state), each split into the Highland and Olympia zones. The states are from the page's legend.

const LIFT_STATES: Record<string, State> = {
  運行中: { status: 'open' },
  運行予定: { status: 'closed', basis: 'being prepared to open' },
  天候調査中: { status: 'closed', basis: 'waiting for the weather' },
  一時運休中: { status: 'closed', basis: 'temporarily suspended' },
  運休中: { status: 'closed' },
};

const RUN_STATES: Record<string, State> = {
  オープン: { status: 'open' },
  一部オープン: { status: 'open', basis: 'partly open' },
  クローズ: { status: 'closed' },
};

const ZONES: Record<string, string> = { 'HIGHLAND ZONE': 'Highland', 'OLYMPIA ZONE': 'Olympia' };

/** English names, from OpenStreetMap. */
const NAMES: Record<string, string> = {
  パノラマ1号: 'Panorama No. 1 Lift',
  パノラマ2号: 'Panorama No. 2 Lift',
  サミットエクスプレス: 'Summit Express',
  パラダイスリフト: 'Paradise Lift',
  エイトゴンドラ: 'Eight Gondola',
  白樺第1リフト: 'Shirakaba No. 1 Lift',
  白樺第2リフト: 'Shirakaba No. 2 Lift',
  白樺第3リフト: 'Shirakaba No. 3 Lift',
  聖火台第1リフト: 'Seikadai No. 1 Lift',
  スノーエスカレーター: 'Snow Escalator',
  シティビュークルーズ: 'City View Cruise',
  シティビューパノラマ: 'City View Panorama',
  女子大回転: "Women's Giant Slalom",
  北かべ: 'North Face',
  ナチュラル: 'Natural',
  パラダイス: 'Paradise',
  レインボー: 'Rainbow',
  白樺サンシャイン: 'Shirakaba Sunshine',
  白樺サントラップ: 'Shirakaba Sun Trap',
  白樺サンライズ: 'Shirakaba Sunrise',
  白樺サンダンス: 'Shirakaba Sundance',
  聖火台オーシャンダイブ: 'Seikadai Ocean Dive',
  聖火台オーシャンクルーズ: 'Seikadai Ocean Cruise',
  聖火台オーシャンストリーム: 'Seikadai Ocean Stream',
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('teine: missing "official" response');
  return load(raw.official);
}

/** "2026.12.29 7:12" */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /(\d{4})\.(\d{1,2})\.(\d{1,2}) (\d{1,2}):(\d{2})/.exec(clean($('.greport__update__content').text()));
  if (!m) return undefined;
  const [month, day, hour] = m.slice(2, 5).map((n) => n.padStart(2, '0'));
  return `${m[1]}-${month}-${day}T${hour}:${m[5]}:00`;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const list = (kind: ItemKind, tab: string, states: Record<string, State>) => {
      const items: SourceItem[] = [];
      let zone = '';
      for (const el of $(tab).find('.title-en, li.list-label__item').toArray()) {
        if ($(el).hasClass('title-en')) {
          zone = clean($(el).text());
          continue;
        }
        const name = clean($(el).find('.list-label__title').text());
        const text = clean($(el).find('.list-label__status').text());
        const hours = hoursOf($(el).find('.list-label__text').text());
        items.push({
          kind,
          source_name: NAMES[name] ?? name,
          ...(zone ? { sector: ZONES[zone] ?? zone } : {}),
          ...(states[text] ?? { status: 'unknown' }),
          raw_status: text,
          ...(hours ? { hours } : {}),
        });
      }
      return withStates(items, `teine: ${kind}s`);
    };
    return onlyFromToday([...list('lift', '#LiftTab', LIFT_STATES), ...list('run', '#CourseTab', RUN_STATES)], changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
