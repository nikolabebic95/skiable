import { describe, expect, it } from 'vitest';
import type { ResortConfig } from '../../scripts/lib/types.ts';
import { powdrAdapter } from './powdr.ts';

const config = { id: 'test', timezone: 'America/Denver' } as ResortConfig;
const adapter = powdrAdapter();

const lift = (name: string, over = {}) => ({ name, sector: { name: 'Base' }, type: 'quad', hours: '9:00 a.m. - 4:00 p.m.', season: 'winter', status: 'open', updated: 1000, ...over });
const trail = (name: string, over = {}) => ({ name, sector: { name: 'Bowl' }, type: 'alpine_trail', season: 'winter', status: 'open', updated: 1000, ...over });
const report = (lifts: object[], trails: object[]) => ({ official: JSON.stringify({ lift: lifts, trail: trails }) });

describe('Powdr adapter', () => {
  it("reads the page's states, and doesn't guess at others", () => {
    const states = ['open', 'opening', 'opened_and_groomed', 'closed', 'close', 'on_hold', 'on-hold', 'expected', 'new-state'];
    const items = adapter.parse(report([lift('Chair')], states.map((status) => trail(status, { status }))), config);
    expect(items.filter((i) => i.kind === 'run').map((i) => i.status)).toEqual([
      'open', 'open', 'open', 'closed', 'closed', 'closed', 'closed', 'unknown', 'unknown',
    ]);
  });

  it('keeps ski runs and parks, and leaves out the other trails and the summer lifts', () => {
    const trails = [
      trail('Run'),
      trail('Park', { type: 'terrain_park_trail', season: 'summer' }),
      ...['mountain_bike_trail', 'hiking_trail', 'cross_country_trail', 'snowshoe', 'uphill_trail'].map((type) => trail(type, { type })),
    ];
    const items = adapter.parse(report([lift('Chair'), lift('Tram', { season: 'all' }), lift('Bike lift', { season: 'summer' })], trails), config);
    expect(items.map((i) => i.source_name)).toEqual(['Run', 'Park', 'Chair', 'Tram']);
  });

  it('reads the ways hours are written', () => {
    const hours = ['9:00 a.m. - 4:00 p.m.', '9 am - 3:45 pm', '9a-2:30P', '12 pm - 8 pm', '9:00am- 4:00pm daily', '9:00am - 4:30pm daily, 4:00pm - 8:30pm for night skiing', 'Weekends only', ''];
    const items = adapter.parse(report(hours.map((h) => lift(h, { hours: h })), [trail('Run')]), config);
    expect(items.filter((i) => i.kind === 'lift').map((i) => i.hours && `${i.hours.opens}-${i.hours.closes}`)).toEqual([
      '09:00-16:00', '09:00-15:45', '09:00-14:30', '12:00-20:00', '09:00-16:00', undefined, undefined, undefined,
    ]);
  });

  it('takes the resort hours from the lifts, without carpets and closed lifts', () => {
    const lifts = [
      lift('Chair', { status: 'expected' }),
      lift('Tram', { hours: '9:30 a.m. - 4:30 p.m.' }),
      lift('Tubing carpet', { type: 'carpet', hours: '8 am - 9 pm' }),
      lift('Closed chair', { status: 'closed', hours: '8 am - 9 pm' }),
    ];
    expect(adapter.hours(report(lifts, [trail('Run')]), config)).toEqual([{ opens: '09:00', closes: '16:30' }]);
  });

  it('dates the report by its newest edit, not counting what it leaves out', () => {
    const raw = report([lift('Chair', { updated: 1798375536 })], [trail('Run'), trail('Bike', { type: 'mountain_bike_trail', updated: 1798999999 })]);
    expect(adapter.sourceChangedAt(raw, config)).toBe(new Date(1798375536_000).toISOString());
  });

  it('refuses a report without lifts or runs', () => {
    expect(() => adapter.parse(report([], [trail('Run')]), config)).toThrow('0 lifts');
    expect(() => adapter.parse(report([lift('Chair')], []), config)).toThrow('0 runs');
  });
});
