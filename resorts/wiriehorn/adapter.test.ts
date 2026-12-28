import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('wiriehorn'), loadResortConfig('wiriehorn'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const ids = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.source_id).sort();
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('wiriehorn adapter', () => {
  it('reads only its own lifts and runs, as of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([4, 7]);
    expect(count('run')).toEqual([2, 15]);
    expect(ids('lift')).toEqual(['A', 'B', 'C', 'D', 'l', 'm', 'n']);
    // Grimmialp's 11 is another run.
    expect(items.filter((i) => i.source_id === '11').map((i) => i.source_name)).toEqual(['Tubelfärrich Steilhang']);
    expect(items.filter((i) => i.sector === 'Springenboden').map((i) => i.source_id ?? i.source_name).sort()).toEqual(['21', '22', '23', '24', 'Pisten Kinderlifte', 'l', 'm', 'n']);
    expect(named('Pisten Kinderlifte')).toEqual([['run', undefined, 'open']]);
  });
});
