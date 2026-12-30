import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('elsigenalp'), loadResortConfig('elsigenalp'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const ids = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.source_id).sort();
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('elsigenalp adapter', () => {
  it('reads only its own lifts and runs, as of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([10, 10]);
    expect(count('run')).toEqual([14, 19]);
    expect(named('Hohmatti')).toEqual([['lift', 'F06', 'open']]);
    expect(named('Rennpiste Parsenn')).toEqual([['run', '115', 'closed']]);
    expect(named('Chrindepiste')).toEqual([['run', '122', 'closed']]);
  });
});
