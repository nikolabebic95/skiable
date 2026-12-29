import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('moleson'), loadResortConfig('moleson'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const status = (kind: string, name: string) => items.filter((i) => i.kind === kind && i.source_name === name).map((i) => i.status);

describe('moleson adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([3, 8]);
    expect(count('run')).toEqual([1, 9]);
    expect(status('run', 'La Braya')).toEqual(['closed']);
    expect(status('run', 'Piste de Plan-Francey')).toEqual(['open']);
    expect(status('lift', 'Moléson-Village')).toEqual(['closed', 'closed']);
    expect(status('lift', 'Plan-Francey')).toEqual(['open']);
  });
});
