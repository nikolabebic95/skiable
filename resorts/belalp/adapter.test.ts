import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('belalp'), loadResortConfig('belalp'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('belalp adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([9, 10]);
    expect(count('run')).toEqual([12, 34]);
    expect(named('Hohstock')).toEqual([['lift', 'F', 'closed']]);
    expect(named('Aussichtspunkt')).toEqual([['run', '9a', 'closed']]);
    expect(named('Fülmoos')).toEqual([['run', '53', 'open']]);
    expect(named('Funslope Schneekringel')).toEqual([['run', undefined, 'closed']]);
  });
});
