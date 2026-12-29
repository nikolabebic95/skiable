import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://palcallresort.com/en/ (English), "Today's News": a panel with a table of the lifts that every page of the site
// has. Lifts only: the open slopes are in a text there ("D2,D3,D4,…") that can stay as it is for days, without the closed ones.

/** A script on the page puts the English words in place of any Japanese ones. */
const STATES: Record<string, State> = {
  Operating: { status: 'open' },
  運行中: { status: 'open' },
  'Operation Slowed': { status: 'open', basis: 'running slowly' },
  減速運転: { status: 'open', basis: 'running slowly' },
  'Temporarily Suspended': { status: 'closed', basis: 'on hold' },
  待機調査: { status: 'closed', basis: 'on hold' },
  Closed: { status: 'closed' },
  運休: { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('palcall: missing "official" response');
  return load(raw.official);
}

/** "2026.12.29 8:02 update" */
function changedAt($: ReturnType<typeof page>): string | undefined {
  const m = /(\d{4})\.(\d{1,2})\.(\d{1,2}) (\d{1,2}):(\d{2})/.exec(clean($('.head-update').first().text()));
  if (!m) return undefined;
  const [y, month, day, h, min] = m.slice(1).map((s) => s.padStart(2, '0'));
  return `${y}-${month}-${day}T${h}:${min}:00`;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const items = $('.condition-lift tr')
      .toArray()
      .map((tr): SourceItem => {
        const text = clean($(tr).children('td').text().replaceAll('\u200b', ''));
        return { kind: 'lift', source_name: clean($(tr).children('th').text()), ...(STATES[text] ?? { status: 'unknown' }), raw_status: text };
      });
    const changed = changedAt($);
    if (!changed) throw new Error('palcall: no update time on the page');
    return onlyFromToday(withStates(items, 'palcall: lifts'), changed.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
