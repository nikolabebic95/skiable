import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('49north');
const raw = loadFixtures('49north');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string, from = items) => from.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('49north adapter', () => {
  it('reads every trail once, with a groomed one as open', () => {
    // 97 rows: three trails are in two basins, and one row has lost its name. Three more are only in the map's script
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([66, 30, 96]);
    expect(find('Virtue')).toMatchObject({ status: 'open', sector: 'SUNRISE BASIN' });
    expect(find('4800 Road')).toMatchObject({ status: 'open', basis: 'groomed', sector: 'WEST BASIN' });
    expect(find('Bakken')).toMatchObject({ status: 'closed', sector: 'WEST BASIN' });
    expect(find('Bishop')).toMatchObject({ status: 'open', sector: 'CENTRAL BASIN' });
  });

  it('reports the chairs that are running, and nothing about the others', () => {
    expect(items.filter((i) => i.kind === 'lift').map((i) => [i.source_name, i.status])).toEqual([
      ['Northern Spirit High Speed Quad', 'open'],
      ['Sunrise Quad', 'open'],
      ['Dreamer Quad', 'open'],
      ['Silver Lode Double', 'open'],
      ['Gold Fever Conveyor', 'open'],
    ]);
    const odd = raw.conditions.replace('Sunrise Quad, Dreamer Quad', 'Sunrise Quad (on hold), Dreamer Quad');
    expect(find('Sunrise Quad (on hold)', adapter.parse({ ...raw, conditions: odd }, config))).toMatchObject({ status: 'unknown' });
    const and = raw.conditions.replace('Silver Lode Double, Gold Fever Conveyor', 'Silver Lode Double, and Gold Fever Conveyor');
    expect(and).not.toBe(raw.conditions);
    expect(find('Gold Fever Conveyor', adapter.parse({ ...raw, conditions: and }, config))).toMatchObject({ status: 'open' });
  });

  it('keeps the trails when the conditions report is missing', () => {
    const only = adapter.parse({ trails: raw.trails }, config);
    expect([count('run', undefined, only), count('lift', undefined, only)]).toEqual([96, 0]);
  });

  it("doesn't guess at a state it doesn't know, or at a trail its two basins disagree on", () => {
    const parse = (trails: string) => adapter.parse({ trails }, config);
    expect(find('Bakken', parse(raw.trails.replaceAll('Closed', 'Hold')))).toMatchObject({ status: 'unknown', raw_status: 'Hold' });
    const last = raw.trails.lastIndexOf('<h4>Lost Dutchman');
    const split = raw.trails.slice(0, last) + raw.trails.slice(last).replace('Groomed', 'Closed');
    expect(find('Lost Dutchman', parse(split))).toMatchObject({ status: 'unknown', raw_status: 'Groomed; Closed' });
  });

  it('refuses pages without the lists', () => {
    expect(() => adapter.parse({ trails: '<p>Maintenance</p>' }, config)).toThrow('49north: no trails');
    expect(() => adapter.parse({ ...raw, conditions: '<p>Maintenance</p>' }, config)).toThrow('Chairs Operating');
  });

  it("takes the trails' own update time, not the weather's", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-25T04:12:00');
  });
});
