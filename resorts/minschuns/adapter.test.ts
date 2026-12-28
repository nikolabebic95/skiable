import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('minschuns'), loadResortConfig('minschuns'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('minschuns adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([4, 4]);
    expect(count('run')).toEqual([10, 13]);
    expect(named('Minschuns')).toEqual([['run', '1', 'open'], ['lift', undefined, 'open'], ['run', '1b', 'open']]);
    expect(named('Pista Urs Imboden')).toEqual([['run', '1a', 'closed']]);
  });
});
