import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('laberra'), loadResortConfig('laberra'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const status = (kind: string, name: string) => items.filter((i) => i.kind === kind && i.source_name === name).map((i) => i.status);

describe('laberra adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([2, 6]);
    expect(count('run')).toEqual([1, 10]);
    expect(status('run', 'Espace débutant')).toEqual(['open']);
    expect(status('run', 'Gîte des Communs')).toEqual(['closed']);
    expect(status('lift', 'Gîte des Communs')).toEqual(['closed']);
    expect(status('lift', 'Le Brand - La Berra')).toEqual(['open']);
  });
});
