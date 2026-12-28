import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('taos');
const raw = loadFixtures('taos');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (kind: string, name: string) => items.filter((i) => i.kind === kind && i.source_name === name);
const count = (list: typeof items, status: string) => list.filter((i) => i.status === status).length;

describe('taos adapter', () => {
  it('counts the open lifts and slopes', () => {
    expect([runs.length, count(runs, 'open'), count(runs, 'closed')]).toEqual([101, 44, 57]);
    expect([lifts.length, count(lifts, 'open'), count(lifts, 'closed')]).toEqual([13, 12, 1]);
  });

  it('reads states and areas', () => {
    expect(find('lift', 'Kachina Peak')).toMatchObject([{ status: 'closed', sector: 'Back Side' }]);
    expect(find('run', 'Bambi')).toMatchObject([{ status: 'open', sector: 'Front Side' }]);
    expect(find('run', "Al's Run")).toMatchObject([{ status: 'closed' }]);
  });

  it('fails when the page has no lists', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow('0 lifts and 0 runs');
  });
});
