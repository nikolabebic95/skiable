import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('champex'), loadResortConfig('champex'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const status = (kind: string, name: string) => items.filter((i) => i.kind === kind && i.source_name === name).map((i) => i.status);

describe('champex adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([4, 4]);
    expect(count('run')).toEqual([7, 11]);
    expect(status('run', 'La Noire')).toEqual(['closed']);
    expect(status('run', '8 Combe des Arolles')).toEqual(['open']);
    expect(status('lift', 'La Breya 1')).toEqual(['open']);
  });
});
