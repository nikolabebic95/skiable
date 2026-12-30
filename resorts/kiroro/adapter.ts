import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://www.kiroro.co.jp/dashboard/ (English). Lifts, courses and tree-run areas are lists with a state as a
// class name, whose meaning is from the page's stylesheet and lift-status.js. The page refreshes its lifts from
// /wp-json/kiroro/v1/lifts/en, which answers 403 to us, so only the page itself is read.

const STATES: Record<string, State> = {
  open: { status: 'open' },
  active: { status: 'open' },
  slow: { status: 'open', basis: 'running slowly' },
  wait: { status: 'closed', basis: 'waiting to start' },
  survey: { status: 'closed', basis: 'being checked before opening' },
  hold: { status: 'closed', basis: 'on hold' },
  close: { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('kiroro: missing "official" response');
  return load(raw.official);
}

/** "Lift and Trail Status<br>2026/12/28 15:30" */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /Lift and Trail Status\s*(\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2})/.exec(clean($('.widget-wrap p').text()));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const items = $('.operation-status-item')
      .toArray()
      .map((el): SourceItem => {
        const status = $(el).children('.status');
        const text = clean(status.text());
        const lift = $(el).attr('data-lift-id');
        const tree = $(el).closest('#tree-courseOpenInfo').length > 0;
        const number = clean($(el).children('.num').text());
        const hours = lift ? hoursOf(text) : undefined;
        return {
          kind: lift ? 'lift' : 'run',
          // Tree-run areas are numbered from 1 again.
          source_id: lift ?? (tree ? `tree-${number}` : number),
          // The name is the item's own text, followed by "（Groomed）" on groomed courses.
          source_name: clean($(el).contents().filter((_, n) => n.type === 'text').text()).replace(/\s*\([^()]*\)$/, ''),
          ...(STATES[(status.attr('class') ?? '').replace(/^status\s*/, '').trim()] ?? { status: 'unknown' }),
          raw_status: text.replace(/\s*\d.*$/, ''),
          ...(tree ? { sector: 'Tree run area' } : {}),
          ...(hours ? { hours } : {}),
        };
      });
    const lifts = withStates(items.filter((i) => i.kind === 'lift'), 'kiroro: lifts');
    const runs = withStates(items.filter((i) => i.kind === 'run'), 'kiroro: runs');
    return onlyFromToday([...lifts, ...runs], changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
