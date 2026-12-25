import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('bansko');
const items = adapter.parse(loadFixtures('bansko'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('bansko adapter', () => {
  it('reads every lift and run', () => {
    expect([open(lifts), lifts.length]).toEqual([10, 14]);
    expect([open(runs), runs.length]).toEqual([10, 17]);
  });

  it('keeps the ski roads apart from runs 1 and 2', () => {
    expect(runs.filter((r) => r.source_id === '1' || r.source_id === '2')).toHaveLength(2);
    expect(runs.filter((r) => /^Ski road/.test(r.source_name)).map((r) => r.source_id)).toEqual([undefined, undefined]);
  });

  it('throws on a page without the lists', () => {
    expect(() => adapter.parse({ status: '<html></html>' }, config)).toThrow(/bansko/);
  });
});
