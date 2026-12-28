import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('klewenalp'), loadResortConfig('klewenalp'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('klewenalp adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([8, 15]);
    expect(count('run')).toEqual([7, 14]);
    expect(named('Chälen')).toEqual([['run', '1', 'open'], ['lift', 'J', 'closed']]);
    expect(named('Twäregg')).toEqual([['run', '10', 'closed'], ['lift', 'L2', 'closed']]);
  });
});
