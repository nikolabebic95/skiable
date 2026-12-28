import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';

// Source: https://www.snowtomamu.jp/winter/ski/ski-slope/condition/ (Japanese). Lifts are labels on a map and courses are
// tooltips on another, each with its number and state as class names. The states are from the page's legend and
// stylesheet; when this was written, before opening, all lifts were stopped and all courses open. Each map has its own
// time of update.

const LIFT_STATES: Record<string, State> = {
  running: { status: 'open' },
  schedule: { status: 'closed', basis: 'scheduled to run' },
  survey: { status: 'closed', basis: 'weather being checked' },
  tempstop: { status: 'closed', basis: 'temporarily stopped' },
  // 終日運休・営業時間外: all day, or outside operating hours
  stopped: { status: 'closed' },
};
const RUN_STATES: Record<string, State> = {
  running: { status: 'open' },
  stopped: { status: 'closed' },
};

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('tomamu: missing "official" response');
  return load(raw.official);
}

/** "2026.12.29 03:48 更新" */
function changedAt($: ReturnType<typeof load>, section: string): string | undefined {
  const m = /(\d{4})\.(\d{2})\.(\d{2}) (\d{2}:\d{2}) 更新/.exec(clean($(`${section} .condition-update`).first().text()));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:00` : undefined;
}

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const classes = (el: Parameters<typeof $>[0]) => ($(el as never).attr('class') ?? '').split(/\s+/);
    const stateOf = (names: string[]) => names.find((n) => n.startsWith('is-'))?.slice(3) ?? '';
    const lifts = $('.lift-map .lift-name')
      .toArray()
      .map((el): SourceItem => {
        const names = classes(el);
        return {
          kind: 'lift',
          source_id: names.find((n) => n !== 'lift-name' && !n.startsWith('is-')),
          source_name: clean($(el).text()),
          ...(LIFT_STATES[stateOf(names)] ?? { status: 'unknown' }),
          raw_status: stateOf(names),
        };
      });
    const runs = $('#course-status .tooltip-box')
      .toArray()
      .map((el): SourceItem => {
        const names = classes(el);
        return {
          kind: 'run',
          source_id: names.find((n) => n.startsWith('tooltip-c'))?.slice('tooltip-'.length),
          source_name: clean($(el).find('.tooltip-box-title').text()),
          ...(RUN_STATES[stateOf(names)] ?? { status: 'unknown' }),
          raw_status: clean($(el).find('.tooltip-box-p').text()) || stateOf(names),
        };
      });
    return [
      ...onlyFromToday(withStates(lifts, 'tomamu: lifts'), changedAt($, '#lift-condition')?.slice(0, 10), today),
      ...onlyFromToday(withStates(runs, 'tomamu: runs'), changedAt($, '#course-status')?.slice(0, 10), today),
    ];
  },

  /** The later of the two maps' times. */
  sourceChangedAt(raw) {
    const $ = page(raw);
    return ['#lift-condition', '#course-status'].map((s) => changedAt($, s)).filter((t) => t !== undefined).sort().at(-1);
  },
};

export default adapter;
