import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('grimmialp'), loadResortConfig('grimmialp'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const ids = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.source_id).sort();
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('grimmialp adapter', () => {
  it('reads only its own lifts and runs, as of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([2, 3]);
    expect(count('run')).toEqual([1, 6]);
    expect(ids('lift')).toEqual(['G', 'H', 'I']);
    // Wiriehorn's 11 is another run.
    expect(items.filter((i) => i.source_id === '11').map((i) => i.source_name)).toEqual(['Stierenberg–Nydegg']);
    expect(named('Egg')).toEqual([['run', '17', 'open']]);
  });
});
