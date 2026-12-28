import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('schilthorn'), loadResortConfig('schilthorn'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('schilthorn adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([13, 14]);
    expect(count('run')).toEqual([18, 29]);
    expect(named('Gimmeln')).toEqual([['lift', 'schilthorn-18', 'closed']]);
    expect(named('23 Gimmeln')).toEqual([['run', 'schilthorn-70', 'closed']]);
    expect(named('8a Riggli')).toEqual([['run', 'schilthorn-4021196', 'open']]);
  });
});
