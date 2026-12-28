import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('lauchernalp'), loadResortConfig('lauchernalp'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('lauchernalp adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([7, 7]);
    expect(count('run')).toEqual([9, 13]);
    expect(named('Wiler-Lauchernalp')).toEqual([['lift', 'A', 'open']]);
    expect(named('Hockenhorn')).toEqual([['run', '10', 'open']]);
    expect(named('National')).toEqual([['run', '6', 'closed']]);
  });
});
