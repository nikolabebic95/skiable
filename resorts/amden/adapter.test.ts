import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('amden'), loadResortConfig('amden'));

describe('amden adapter', () => {
  it('drops the kind of run or lift from the names', () => {
    const names = items.map((i) => `${i.kind} ${i.source_name}`);
    expect(names).toEqual(expect.arrayContaining(['run Mattstock 1', 'run Sell - Arven', 'lift Mattstock', 'lift Sell']));
  });
});
