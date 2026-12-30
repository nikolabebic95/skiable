import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('pizol'), loadResortConfig('pizol'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('pizol adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([12, 12]);
    expect(count('run')).toEqual([28, 41]);
    expect(named('Pardiel-Laufböden')).toEqual([['lift', 'B', 'open']]);
    expect(named('Speedcheck Chli Täli')).toEqual([['run', undefined, 'open']]);
    expect(named('Speedcheck Zanuz')).toEqual([]);
    expect(named('Valeis')).toEqual([['run', '15', 'open']]);
  });
});
