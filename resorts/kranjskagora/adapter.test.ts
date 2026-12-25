import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('kranjskagora');
const items = adapter.parse(loadFixtures('kranjskagora'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('kranjskagora adapter', () => {
  it('reads the lifts, open when the icon spins', () => {
    expect([open(lifts), lifts.length]).toEqual([9, 13]);
    expect(runs).toHaveLength(0);
  });

  it('throws on a page without the lists', () => {
    expect(() => adapter.parse({ status: '<html></html>' }, config)).toThrow(/kranjskagora/);
  });
});
