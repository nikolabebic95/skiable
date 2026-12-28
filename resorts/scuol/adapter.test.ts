import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('scuol'), loadResortConfig('scuol'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('scuol adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([14, 15]);
    expect(count('run')).toEqual([20, 26]);
    expect(named('Salaniva')).toEqual([['lift', 'G', 'closed']]);
    expect(named('Via Champatsch')).toEqual([['run', '20', 'closed']]);
    expect(named('Zauberteppich Ftan')).toEqual([['lift', undefined, 'open']]);
  });
});
