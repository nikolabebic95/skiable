import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://aomorispring.com/ski/lift-course-status (English). Two tables of courses (Course, Status) and one of
// lifts (Lift, Status, Hours, Remarks). Only "Open" and "Closed" were in use when this was written.

const STATES: Record<string, State> = {
  Open: { status: 'open' },
  Closed: { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('aomorispring: missing "official" response');
  return load(raw.official);
}

/** "Updated: 2026-12-28, 17:11" */
function changedAt($: ReturnType<typeof load>): string | undefined {
  const m = /Updated: ?(\d{4}-\d{2}-\d{2}), ?(\d{2}:\d{2})/.exec(clean($('p').text()));
  return m ? `${m[1]}T${m[2]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const table = (heading: string, kind: SourceItem['kind']) =>
      $('table')
        .filter((_, t) => clean($(t).find('th').first().text()) === heading)
        .find('tbody tr')
        .toArray()
        .map((el): SourceItem => {
          const [name = '', state = '', time = ''] = $(el).children('td').toArray().map((td) => clean($(td).text()));
          const hours = hoursOf(time);
          return { kind, source_name: name, ...(STATES[state] ?? { status: 'unknown' }), raw_status: state, ...(hours ? { hours } : {}) };
        });
    const lifts = withStates(table('Lift', 'lift'), 'aomorispring: lifts');
    const runs = withStates(table('Course', 'run'), 'aomorispring: runs');
    return onlyFromToday([...lifts, ...runs], changedAt($)?.slice(0, 10), today);
  },

  sourceChangedAt: (raw) => changedAt(page(raw)),
};

export default adapter;
