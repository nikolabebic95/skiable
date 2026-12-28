import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('betelberg'), loadResortConfig('betelberg'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const ids = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.source_id).sort();
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('betelberg adapter', () => {
  it('reads only its own lifts and runs, as of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([12, 12]);
    expect(count('run')).toEqual([12, 15]);
    // Not Oeschinensee's 1, 2, 3 and 5.
    expect(ids('run')).toEqual(['1', '10', '11', '12', '13', '15', '16', '17', '2', '2a', '3', '4', '5', '6', '8']);
    expect(named('Badweide')).toEqual([['run', '4', 'closed']]);
    expect(named('Cross Park Betelberg')).toEqual([['run', '15', 'open']]);
  });
});
