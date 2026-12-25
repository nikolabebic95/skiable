import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('pamporovo');
const items = adapter.parse(loadFixtures('pamporovo'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('pamporovo adapter', () => {
  it('reads every lift and run of both areas', () => {
    expect([open(lifts), lifts.length]).toEqual([13, 17]);
    expect([open(runs), runs.length]).toEqual([18, 27]);
    expect(runs.filter((r) => r.sector === 'Mechi chal')).toHaveLength(4);
  });

  it('maps the numeric states', () => {
    expect(runs.find((r) => r.source_name === 'Snezhanka')?.status).toBe('open');
    expect(runs.find((r) => r.source_name === 'Stoykite 2')?.status).toBe('closed');
  });

  it('throws on a page without the lists', () => {
    expect(() => adapter.parse({ lifts: '<html></html>', slopes: '<html></html>' }, config)).toThrow(/pamporovo/);
  });
});
