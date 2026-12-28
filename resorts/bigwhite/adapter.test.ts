import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('bigwhite');
const raw = loadFixtures('bigwhite');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);
const lift = (name: string, from: string, to: string) => find(name, adapter.parse({ ...raw, lifts: raw.lifts.replaceAll(from, to) }, config));

describe('bigwhite adapter', () => {
  it('reads every lift, and the runs of every lift', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([12, 2]);
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([107, 11]); // the page says 107 open
    expect(find('Falcon Double Chair')).toMatchObject({ kind: 'lift', status: 'closed' });
    expect(find('Happy Valley Way')).toMatchObject({ kind: 'run', status: 'open', basis: 'groomed' });
    expect(find('Blue Moon')).toMatchObject({ status: 'closed', sector: 'Gem Lake Express Quad' });
  });

  it('counts a lift on standby as closed even when its text says "Open", and leaves a state it does not know unknown', () => {
    expect(find('Gem Lake Express Quad')).toMatchObject({ status: 'closed', basis: 'on standby', raw_status: 'slow_zone_icon: Open' });
    expect(lift('Plaza Quad Chair', 'open_icon', 'wind_icon')).toMatchObject({ status: 'unknown' });
  });

  it('takes hours only when they hold today', () => {
    const night = { opens: '09:15', closes: '20:00' };
    const on = (day: string) => lift('Bullet Express Quad', 'December 28th, 2026', day)?.hours;
    expect(on('December 28th, 2026')).toEqual(night);
    expect(on('January 2nd, 2027')).toEqual(night);
    expect(on('December 31st, 2026')).toBeUndefined(); // closes earlier that day
    expect(on('January 3rd, 2027')).toBeUndefined();
    expect(find('Ridge Rocket Express Quad')?.hours).toEqual({ opens: '09:15', closes: '16:00' });
    expect(find('Lara’s Gondola (free access)')?.hours).toBeUndefined(); // hours by weekday
  });

  it('refuses pages without the panels', () => {
    expect(() => adapter.parse({ lifts: '<p>Maintenance</p>', runs: '<p>Maintenance</p>' }, config)).toThrow('bigwhite: parsed 0 lifts');
  });

  it("reads the older of the two pages' times, in Mountain time", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T08:31:00-07:00');
    expect(adapter.sourceChangedAt!({ ...raw, runs: raw.runs.replace('9:15 AM', '12:05 AM') }, config)).toBe('2026-12-28T00:05:00-07:00');
    expect(adapter.sourceChangedAt!({ ...raw, runs: '' }, config)).toBeUndefined();
  });
});
