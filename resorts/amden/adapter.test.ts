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

  it('has no state for Leistkamm 1 and 2 when they disagree, and leaves 3 alone', () => {
    const states = items.filter((i) => i.source_name.startsWith('Leistkamm ')).map((i) => `${i.source_name} ${i.status}`).sort();
    expect(states).toEqual(['Leistkamm 1 unknown', 'Leistkamm 2 unknown', 'Leistkamm 3 open']);
  });
});
