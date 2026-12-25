import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('borovets');
const items = adapter.parse(loadFixtures('borovets'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('borovets adapter', () => {
  it('reads every lift and run', () => {
    expect([open(lifts), lifts.length]).toEqual([8, 12]);
    expect([open(runs), runs.length]).toEqual([16, 31]);
  });

  it('leaves a partly opened run unknown', () => {
    expect(runs.find((r) => r.source_id === '10')).toMatchObject({ source_name: 'Sitnyakovo 1', status: 'unknown' });
  });

  it('throws on a page without the lists', () => {
    expect(() => adapter.parse({ lifts: '<html></html>', slopes: '<html></html>' }, config)).toThrow(/borovets/);
  });
});
