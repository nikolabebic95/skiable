import { describe, expect, it } from 'vitest';
import { mtnPowderAdapter } from './mtnpowder.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test', timezone: 'America/Denver' } as ResortConfig;
const adapter = mtnPowderAdapter();
const HOURS = { Friday: { Open: '9:00 AM', Close: '4:00 PM' } };

/** A feed built at `time` on Friday 25 December 2026, Denver time. */
function feed(time: string, lifts: object[], trails: object[] = [{ Name: 'Run', StatusEnglish: 'open' }]) {
  return { mtnpowder: JSON.stringify({ LastUpdate: `2026-12-25T${time}:00-0700`, MountainAreas: [{ Name: 'Front', Trails: trails, Lifts: lifts }] }) };
}
const lift = (state: string, time = '10:00', Hours: object = HOURS) =>
  adapter.parse(feed(time, [{ Name: 'Lift', StatusEnglish: state, StatusId: 0, Hours }]), config).find((i) => i.kind === 'lift')!;

describe('MtnPowder adapter', () => {
  it.each([
    ['open', 'open', undefined],
    ['closed', 'closed', undefined],
    ['hold', 'closed', 'on hold'],
    ['weather_hold', 'closed', 'on hold because of the weather'],
    ['wind_hold', 'closed', 'on hold because of wind'],
    ['wind_closure', 'closed', 'closed because of wind'],
    ['delayed', 'closed', 'opening delayed'],
    ['30_minutes_or_less', 'closed', 'opening within 30 minutes'],
    ['pending_mitigation', 'closed', 'closed until avalanche control is done'],
    ['closed_race_in_progress', 'closed', 'closed for a race or event'],
    ['open_ski_school_only', 'closed', 'open for ski school only'],
    ['open_ski_ride_school_only', 'closed', 'open for ski school only'],
    ['lower_open', 'unknown', 'only the lower part is open'],
    ['upper_open', 'unknown', 'only the upper part is open'],
    ['groomers_choice', 'unknown', 'listed as "Groomer\'s Choice", not as open or closed'],
    ['anticipated_weather_impact', 'unknown', 'may not open because of the weather'],
    ['some_new_state', 'unknown', undefined],
  ])('reads %s as %s', (state, status, basis) => {
    const it = lift(state);
    expect([it.status, it.basis, it.raw_status]).toEqual([status, basis, `${state} (0)`]);
  });

  it.each(['scheduled', 'expected'])("counts a lift that is %s as open only until its opening time, by the resort's clock", (state) => {
    expect(lift(state, '08:59')).toMatchObject({ status: 'open', basis: `${state} to open today` });
    expect(lift(state, '09:00')).toMatchObject({ status: 'unknown', basis: `${state}, but not reported open yet` });
    expect(lift(state, '08:59', { Friday: { Open: '', Close: '' } }).status).toBe('unknown');
  });

  it("uses the weekday's hours for the resort's date, also when it's already tomorrow in UTC", () => {
    const week = { ...HOURS, Saturday: { Open: '8:00 AM', Close: '3:00 PM' } };
    const raw = feed('18:00', [{ Name: 'Lift', StatusEnglish: 'closed', StatusId: 0, Hours: week }]);
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '16:00', from: '2026-12-25', to: '2026-12-25' }]);
  });

  it('takes the hours from lifts that run today, without carpets', () => {
    const at = (Open: string, Close: string) => ({ Friday: { Open, Close } });
    const raw = feed('10:00', [
      { Name: 'Chair', StatusEnglish: 'open', StatusId: 0, Hours: HOURS },
      { Name: 'Closed chair', StatusEnglish: 'closed', StatusId: 1, Hours: at('7:00 AM', '6:00 PM') },
      { Name: 'Beginners', LiftType: 'Magic Carpet', StatusEnglish: 'open', StatusId: 0, Hours: at('8:00 AM', '5:00 PM') },
    ]);
    expect(adapter.hours(raw, config)).toMatchObject([{ opens: '09:00', closes: '16:00' }]);
  });

  it('leaves out uphill, cross-country and snowshoe routes', () => {
    const trails = [{ Name: 'Run' }, { Name: 'Run you may walk up', Difficulty: 'Easy', Touring: 'Yes' }, { Name: 'Loop', Nordic: 'Yes' }, { Name: 'Walk', Difficulty: 'Snowshoe' }, { Name: 'Climb', Difficulty: 'Uphill Access' }];
    const runs = adapter.parse(feed('10:00', [{ Name: 'Lift' }], trails), config).filter((i) => i.kind === 'run');
    expect(runs.map((r) => r.source_name)).toEqual(['Run', 'Run you may walk up']);
  });

  it('is as old as the feed says, and refuses a feed without a date or without lifts', () => {
    expect(adapter.updatedAt(feed('10:00', [{ Name: 'Lift' }]), config).toISOString()).toBe('2026-12-25T17:00:00.000Z');
    expect(() => adapter.parse(feed('soon', [{ Name: 'Lift' }]), config)).toThrow('LastUpdate');
    expect(() => adapter.parse(feed('10:00', []), config)).toThrow('no lifts');
  });
});
