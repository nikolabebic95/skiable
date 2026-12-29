import { describe, expect, it } from 'vitest';
import { closingTimes, daytimeStatus } from './evening.ts';
import type { ResortStatus } from './types.ts';

const VIENNA = 'Europe/Vienna';
/** A time on 15 January in Vienna (UTC+1), or another day of that month. */
const at = (time: string, day = 15) => new Date(`2025-01-${day}T${time}:00+01:00`);
const status = (fetched: Date, more: Partial<ResortStatus> = {}) => ({ resort: 'r', ok: true, fetched_at: fetched.toISOString(), items: [], ...more }) as unknown as ResortStatus;
const lifts = (...closes: string[]) => closes.map((c) => ({ kind: 'lift', source_name: c, status: 'open', hours: { opens: '09:00', closes: c } })) as ResortStatus['items'];

describe('closingTimes', () => {
  const times = (more: Partial<ResortStatus>) => {
    const { lastHour, closed } = closingTimes(status(at('12:00'), more));
    return [lastHour / 60, closed / 60];
  };

  it('takes the last hour from when most lifts close, not from the one that runs longest', () => {
    expect(times({ hours: [{ opens: '09:00', closes: '17:00' }], items: lifts('15:00', '15:30', '15:30', '17:00') })).toEqual([14.5, 17]);
    expect(times({ hours: [{ opens: '09:00', closes: '16:30' }] })).toEqual([15.5, 16.5]);
  });

  it('works without hours, and leaves night skiing out', () => {
    expect(times({})).toEqual([15, 17]);
    expect(times({ hours: [{ opens: '09:00', closes: '21:00' }] })).toEqual([15, 17]);
    expect(times({ items: lifts('16:00', '16:00', '21:00') })).toEqual([15, 17]);
  });
});

describe('daytimeStatus', () => {
  const day = status(at('14:47'));

  it('does nothing during the day, or without a status from today', () => {
    expect(daytimeStatus(day, null, at('14:59'), VIENNA)).toEqual({});
    expect(daytimeStatus(status(at('14:47', 14)), null, at('18:00'), VIENNA)).toEqual({});
    expect(daytimeStatus(status(at('16:47')), null, at('18:00'), VIENNA)).toEqual({});
    expect(daytimeStatus(null, null, at('18:00'), VIENNA)).toEqual({});
  });

  it("doesn't take a status whose newer parts are from after the lifts started to close", () => {
    const mixed = status(at('12:00'), { failed_at: at('16:47').toISOString() });
    expect(daytimeStatus(mixed, null, at('17:17'), VIENNA)).toEqual({});
    expect(daytimeStatus(mixed, day, at('17:17'), VIENNA).publish?.fetched_at).toBe(day.fetched_at);
  });

  it('goes back to live when the resort opens, or at 08:00 if it gives no usable time', () => {
    const until = (...opens: string[]) => {
      const hours = opens.map((o) => ({ opens: o, closes: '16:00' }));
      return daytimeStatus(status(at('14:47'), { hours }), null, at('18:00'), VIENNA).publish?.kept?.until;
    };
    expect(until('09:15', '08:45')).toBe(at('08:45', 16).toISOString());
    expect(until()).toBe(at('08:00', 16).toISOString());
    expect(until('00:00')).toBe(at('08:00', 16).toISOString());
  });

  it("counts evening and morning in the resort's own time", () => {
    // 22:47 UTC is 14:47 in Vancouver and already the next morning in Tokyo.
    const now = new Date('2025-01-16T01:17:00Z');
    const vancouver = status(new Date('2025-01-15T22:47:00Z'));
    expect(daytimeStatus(vancouver, null, now, 'America/Vancouver').publish?.kept).toEqual({ since: now.toISOString(), until: '2025-01-16T16:00:00.000Z' });
    expect(daytimeStatus(vancouver, null, now, 'Asia/Tokyo')).toEqual({});
  });
});
