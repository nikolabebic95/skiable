import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://hodaigi.jp/ (Japanese), the lift and course map on the front page. Every shape has its name in data-name and
// its state as a class. Outside the operating hours the lifts that will run are "being prepared" (準備中).

const STATES: Record<string, State> = {
  'is-active': { status: 'open' },
  'is-ready': { status: 'closed', basis: 'being prepared' },
  'is-close': { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('hodaigi: missing "official" response');
  return load(raw.official);
}

/** "2026年12月29日(火) 08:45更新" */
function changedAt($: ReturnType<typeof page>): string | undefined {
  const m = /(\d{4})年(\d{1,2})月(\d{1,2})日\D*(\d{1,2}):(\d{2})/.exec(clean($('.c__lift_update_sp').first().text()));
  if (!m) return undefined;
  const [y, month, day, h, min] = m.slice(1).map((s) => s.padStart(2, '0'));
  return `${y}-${month}-${day}T${h}:${min}:00`;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const items = new Map<string, SourceItem>();
    for (const el of $('svg [data-name]').toArray()) {
      const css = ($(el).attr('class') ?? '').split(/\s+/).find((c) => c in STATES);
      // "第2西コース 初級（第2ペアリフト）" is a course, its level and its lift.
      const name = $(el).attr('data-name')!.trim().split(/\s/)[0]!;
      const item: SourceItem = { kind: el.tagName === 'g' ? 'lift' : 'run', source_name: name, ...(css ? STATES[css]! : { status: 'unknown' }), raw_status: css };
      // One course can be several shapes.
      const other = items.get(name);
      if (!other || other.status === item.status) items.set(name, other ?? item);
      else items.set(name, { ...item, status: [other, item].some((i) => i.status === 'open') ? 'open' : 'unknown', basis: 'partly open' });
    }
    const all = [...items.values()];
    const changed = changedAt($);
    if (!changed) throw new Error('hodaigi: no update time on the page');
    return onlyFromToday(
      [...withStates(all.filter((i) => i.kind === 'lift'), 'hodaigi: lifts'), ...withStates(all.filter((i) => i.kind === 'run'), 'hodaigi: courses')],
      changed.slice(0, 10),
      today,
    );
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
