import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('wildhaus'), loadResortConfig('wildhaus'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('wildhaus adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([6, 6]);
    expect(count('run')).toEqual([11, 22]);
    expect(named('Yeti')).toEqual([['run', '12', 'open'], ['run', '12a', 'open']]);
    expect(named('Gamsalpbahn')).toEqual([['lift', 'C', 'open']]);
  });
});
