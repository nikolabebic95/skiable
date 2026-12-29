// Many resorts' websites show everything closed once the day is over, which is no help for planning tomorrow. So after
// closing time a resort keeps its status from before the lifts started to close, until it opens the next morning. A resort
// whose website stays useful at night says `evening: live` in its resort.yaml and isn't kept.
import { sourceTime } from './hours.ts';
import { localDate } from './schedule.ts';
import type { ResortStatus } from './types.ts';

const HOUR = 60;
/** When the website is asked again, if the resort doesn't say when it opens, or says something implausible. */
const USUAL_OPENING = '08:00';
const EARLIEST_OPENING = '06:00';
const LATEST_OPENING = '12:00';
/** A resort that stays open later (night skiing), or publishes no hours, counts as closed from here on. */
const LATEST_CLOSING = 17 * HOUR;
/** When most lifts close, if the resort doesn't say. */
const USUAL_CLOSING = 16 * HOUR;
const EARLIEST_CLOSING = 14 * HOUR;

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * HOUR + Number(hhmm.slice(3, 5));
const localMinutes = (now: Date, timeZone: string) => toMinutes(now.toLocaleTimeString('sv-SE', { timeZone }));

/** Whether a resort could be closing or closed for the day now, so that its previous status is needed. */
export function maybeEvening(now: Date, timeZone: string): boolean {
  const minutes = localMinutes(now, timeZone);
  return minutes < toMinutes(LATEST_OPENING) || minutes >= EARLIEST_CLOSING - HOUR;
}

/** When to stop trusting closures (an hour before most lifts close) and when the last lift closes, in local minutes. */
export function closingTimes(status: ResortStatus | undefined): { lastHour: number; closed: number } {
  const lifts = (status?.items ?? []).flatMap((i) => (i.kind === 'lift' && i.hours ? [toMinutes(i.hours.closes)] : [])).sort((a, b) => a - b);
  const last = Math.max(...(status?.hours ?? []).map((h) => toMinutes(h.closes)), ...lifts);
  const most = [lifts[Math.floor(lifts.length / 2)], last].find((m) => m >= EARLIEST_CLOSING && m <= LATEST_CLOSING) ?? USUAL_CLOSING;
  const closed = last >= most ? Math.min(last, LATEST_CLOSING) : LATEST_CLOSING;
  return { lastHour: most - HOUR, closed };
}

/** When the resort opens, as the app shows it: "HH:MM", local time. */
export function openingTime(status: ResortStatus): string {
  const opens = (status.hours ?? []).map((h) => h.opens).sort()[0];
  return opens && opens >= EARLIEST_OPENING && opens <= LATEST_OPENING ? opens : USUAL_OPENING;
}

/**
 * What to do with the daytime status now: `publish` it instead of asking the website, or `save` it while the lifts
 * are closing, when the live status is still what's published. `prev` is the published status, `saved` the one saved
 * by an earlier run. Neither when it's daytime, or there is no status from today to keep.
 */
export function daytimeStatus(prev: ResortStatus | null, saved: ResortStatus | null, now: Date, timeZone: string): { publish?: ResortStatus; save?: ResortStatus } {
  if (prev?.ok && prev.kept && Date.parse(prev.kept.until) > now.getTime()) return { publish: prev };
  const minutes = localMinutes(now, timeZone);
  const today = localDate(now, timeZone);
  const fromToday = (s: ResortStatus | null) => (s?.ok && !s.no_source && localDate(new Date(s.fetched_at), timeZone) === today ? s : undefined);
  const earlier = fromToday(saved);
  const latest = fromToday(prev);
  const { lastHour, closed } = closingTimes(earlier ?? latest);
  if (minutes < lastHour) return {};
  // A status with a part from earlier (failed_at) can have other parts from after the lifts started to close.
  const beforeClosing = latest && localMinutes(new Date(latest.failed_at ?? latest.fetched_at), timeZone) < lastHour ? latest : undefined;
  const day = earlier ?? beforeClosing;
  if (!day) return {};
  if (minutes < closed) return { save: day };
  const tomorrow = new Date(Date.parse(today) + 24 * HOUR * 60_000).toISOString().slice(0, 10);
  const until = new Date(sourceTime(`${tomorrow}T${openingTime(day)}`, timeZone)).toISOString();
  return { publish: { ...day, kept: { since: now.toISOString(), until } } };
}
