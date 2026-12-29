import { load } from 'cheerio';
import type { ItemKind, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://kijimadaira-ski.com/gelande/ (Japanese): a list of lifts and one of courses, each with the time staff last
// changed it. The state is the class of the name; the page's legend says what each means.

const STATES: Record<ItemKind, Record<string, State>> = {
  lift: {
    cirle: { status: 'open' }, // the site's spelling
    tago: { status: 'closed', basis: 'waiting for better weather or an inspection' },
    icox: { status: 'closed' },
  },
  run: {
    cirle: { status: 'open' },
    tago: { status: 'open', basis: 'restricted or partly open' },
    icox: { status: 'closed' },
  },
};

function lists(raw: RawResponses) {
  if (!raw.official) throw new Error('kijimadaira: missing "official" response');
  const $ = load(raw.official);
  return (['リフト運行情報', 'ゲレンデ状況'] as const).map((title, i) => {
    const box = $('.b-slope__item').filter((_, el) => clean($(el).find('.b-slope__item__ttl').text()).startsWith(title)).first();
    const kind: ItemKind = i === 0 ? 'lift' : 'run';
    const items = box.find('.b-slope__item__list span').toArray().map((el): SourceItem => {
      const mark = clean($(el).attr('class'));
      return { kind, source_name: clean($(el).text()), ...(STATES[kind][mark] ?? { status: 'unknown' }), raw_status: mark };
    });
    return { items: withStates(items, `kijimadaira: ${title}`), changed: changedAt(clean(box.find('.b-slope__item__ttl small').text())) };
  });
}

/** "更新日時:2026年12月29日(火)07:33" */
function changedAt(text: string): string | undefined {
  const m = /(\d{4})年(\d{1,2})月(\d{1,2})日\(.\) ?(\d{1,2}):(\d{2})/.exec(text);
  if (!m) return undefined;
  const [month, day, hour] = m.slice(2, 5).map((n) => n.padStart(2, '0'));
  return `${m[1]}-${month}-${day}T${hour}:${m[5]}:00`;
}

const adapter: StatusAdapter = {
  parse: (raw, _config, _failed, today) => lists(raw).flatMap(({ items, changed }) => onlyFromToday(items, changed?.slice(0, 10), today)),

  sourceChangedAt: (raw) => lists(raw).flatMap(({ changed }) => changed ?? []).sort().at(-1),
};

export default adapter;
