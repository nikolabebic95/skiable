import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('tschentenalp'), loadResortConfig('tschentenalp'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const ids = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.source_id).sort();
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('tschentenalp adapter', () => {
  it('reads only its own lifts and runs, as of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([4, 4]);
    expect(count('run')).toEqual([3, 4]);
    expect(ids('lift')).toEqual(['D01', 'D02', 'D03', 'D04']);
    expect(ids('run')).toEqual(['72', '73', '74', '75']);
    expect(named('Skilift rot')).toEqual([['run', '74', 'closed']]);
  });
});
