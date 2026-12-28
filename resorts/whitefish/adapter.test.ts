import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('whitefish');
const raw = loadFixtures('whitefish');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('whitefish adapter', () => {
  it('reads every lift and run, without taking the terrain parks for a lift', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([11, 2]);
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([113, 5]); // the page says 111 open, without the parks
    expect(items.filter((i) => i.status === 'open' && i.kind === 'run' && i.sector !== 'Terrain Parks')).toHaveLength(111);
    expect(find('1000 Turns')).toEqual({ kind: 'run', source_name: '1000 Turns', status: 'open', raw_status: 'Open', sector: 'Chair 1 - Big Mountain Express', basis: 'groomed' });
    expect(find('2nd Street Park')).toMatchObject({ status: 'closed', sector: 'Terrain Parks' });
  });

  it("keeps a run's own state when its lift is closed", () => {
    expect(find('Chair 11 - Flower Point')).toMatchObject({ kind: 'lift', status: 'closed' });
    expect(find('North Fork')).toMatchObject({ status: 'open', sector: 'Chair 11 - Flower Point' });
  });

  it('reads hours with and without minutes', () => {
    expect(find('Chair 1 - Big Mountain Express')?.hours).toEqual({ opens: '09:30', closes: '16:00' });
    expect(find('Chair 11 - Flower Point')?.hours).toEqual({ opens: '09:45', closes: '15:15' });
  });

  it('leaves a state it does not know unknown', () => {
    const held = adapter.parse({ official: raw.official.replaceAll('alt="Open"', 'alt="Hold"') }, config);
    expect(find('Chair 1 - Big Mountain Express', held)).toMatchObject({ status: 'unknown', raw_status: 'Hold' });
    expect(find('1000 Turns', held)).toMatchObject({ status: 'unknown' });
  });

  it('refuses a page without the report', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('whitefish: parsed 0 lifts');
  });

  it("reads the report's time, which is written by hand", () => {
    const at = (from: string, to: string) => adapter.sourceChangedAt!({ official: raw.official.replace(from, to) }, config);
    expect(at('', '')).toBe('2026-12-28T06:30:00');
    expect(at('Monday, Dec. 28, 2026:', 'Happy holidays!')).toBeUndefined();
  });
});
