import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('lafouly'), loadResortConfig('lafouly'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const status = (kind: string, name: string) => items.filter((i) => i.kind === kind && i.source_name === name).map((i) => i.status);

describe('lafouly adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([4, 4]);
    expect(count('run')).toEqual([12, 13]);
    expect(status('run', '8 La Combe verte')).toEqual(['closed']);
    expect(status('run', '1 Petite Combe')).toEqual(['open']);
    expect(status('lift', 'Arpalle 2')).toEqual(['open']);
  });
});
