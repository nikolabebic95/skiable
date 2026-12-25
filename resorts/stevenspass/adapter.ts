import type { HoursPeriod, StatusAdapter } from '../../scripts/lib/types.ts';
import { widest } from '../../scripts/lib/hours.ts';
import { vailResortsAdapter } from '../_shared/vail-resorts.ts';

const vail = vailResortsAdapter();
const BACKSIDE = 'Mill Valley';
const BACKSIDE_LIFTS = /^(Jupiter Express|Southern Cross)$/;

const adapter: StatusAdapter = {
  ...vail,

  /** Night skiing is on the front side only, and the feed doesn't say which of its runs are lit. */
  hours(raw, config): HoursPeriod[] {
    const front = vail.hours(raw, config).map((h) => (h.closes > '18:00' ? { ...h, note: 'after dark only on lit runs' } : h));
    const lifts = vail.parse(raw, config).filter((i) => i.kind === 'lift' && i.status !== 'closed' && BACKSIDE_LIFTS.test(i.source_name));
    const back = widest(lifts.map((l) => l.hours));
    return back ? [...front, { ...back, sector: BACKSIDE }] : front;
  },
};

export default adapter;
