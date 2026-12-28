import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('timberline');
const raw = loadFixtures('timberline');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (name: string, from = items) => from.filter((i) => i.source_name === name);

describe('timberline adapter', () => {
  it('reads the lifts, without the shuttle and the parking lots', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([7, 3]);
    expect(find('Pucci')).toEqual([{ kind: 'lift', source_name: 'Pucci', status: 'open', raw_status: 'Open', hours: { opens: '09:00', closes: '20:00' } }]);
    expect(find('Magic Mile')[0]).toMatchObject({ status: 'closed', basis: 'on hold because of wind' });
    expect(find("Heidi's")).toHaveLength(1);
  });

  it('counts a trail as open unless its comment says closed', () => {
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([46, 13]);
    expect(find('Vicky\'s')[0]).toMatchObject({ status: 'open', basis: 'groomed this morning' });
    expect(find('West Run')[0]).toMatchObject({ status: 'open', raw_status: 'Ungroomed, Early Season Conditions' });
    expect(find("Kipp's Run")[0]).toMatchObject({ status: 'closed', raw_status: 'AM, Closed' }); // groomed, and closed
  });

  it("takes a terrain park's state from the parks' table, apart from the run of the same name", () => {
    expect(find('Blossom Terrain Park')).toEqual([{ kind: 'run', source_name: 'Blossom Terrain Park', status: 'closed', basis: 'waiting for snow', raw_status: 'Waiting for Snow' }]);
    expect(find('Blossom')).toHaveLength(1);
  });

  it('leaves a state it does not know unknown', () => {
    const odd = adapter.parse({ official: raw.official.replaceAll('>Open<', '>Maybe<') }, config);
    expect(find('Pucci', odd)[0]).toMatchObject({ status: 'unknown', raw_status: 'Maybe' });
  });

  it("reads the grooming report's time", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^\d{4}-12-28T06:43:00$/);
  });

  it('refuses a page without the tables', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('timberline: parsed 0 lifts');
  });
});
