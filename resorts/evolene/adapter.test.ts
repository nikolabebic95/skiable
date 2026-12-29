import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('evolene'), loadResortConfig('evolene'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('evolene adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([10, 15]);
    expect(count('run')).toEqual([27, 37]);
    expect(named('Mt Rouge')).toEqual([['lift', 'C', 'open'], ['run', '4', 'open']]);
    expect(named('Fontanesses 3')).toEqual([['lift', undefined, 'open']]);
    expect(named('La Terraz')).toEqual([['lift', undefined, 'closed']]);
    expect(named('Tzaté - Noire')).toEqual([['run', undefined, 'closed']]);
  });
});
