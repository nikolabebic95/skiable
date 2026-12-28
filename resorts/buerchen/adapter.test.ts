import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('buerchen'), loadResortConfig('buerchen'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('buerchen adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([4, 8]);
    expect(count('run')).toEqual([8, 32]);
    expect(named('Moosalp-Express')).toEqual([['lift', undefined, 'open']]);
    expect(named('Brandegga')).toEqual([['run', '3', 'open']]);
    expect(named('Verbindung Unterrat-Moosalp')).toEqual([['run', '23', 'closed']]);
  });
});
