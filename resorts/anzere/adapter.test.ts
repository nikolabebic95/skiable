import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('anzere'), loadResortConfig('anzere'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('anzere adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([9, 12]);
    expect(count('run')).toEqual([24, 34]);
    expect(named('La Kunz')).toEqual([['run', '9', 'open'], ['run', '54', 'closed']]);
    expect(named('Les Grillesses - Le Bâté "Malo Express"')).toEqual([['lift', '4', 'open']]);
  });
});
