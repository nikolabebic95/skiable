import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { ItemStatus } from '../../scripts/lib/types.ts';

const config = loadResortConfig('marbachegg');
const raw = loadFixtures('marbachegg');
const items = adapter.parse(raw, config);
const names = (kind: string, status: ItemStatus) => items.filter((i) => i.kind === kind && i.status === status).map((i) => (i.source_id ? `${i.source_id} ${i.source_name}` : i.source_name));

describe('marbachegg adapter', () => {
  it('reads the lifts, and the runs by their own names', () => {
    expect(names('lift', 'open')).toEqual(['Gondelbahn Marbachegg']);
    expect(names('lift', 'closed')).toEqual(['Skilifte Marbachegg', 'Kinderskilift Tal']);
    expect(names('run', 'closed')).toEqual(['G Burehof-Piste / Familienpiste', 'F Mittelpiste', 'E Schafport-Piste', 'A Brunnenmoos', 'C Sidenmoos', 'B Obersidenmoos']);
    expect(items).toHaveLength(9);
  });

  it('reads the hours and day of what is open', () => {
    expect(items[0].hours).toEqual({ opens: '09:00', closes: '17:00' });
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T00:00:00');
    expect(adapter.sourceChangedAt!({ official: raw.official.replaceAll('--open', '--closed') }, config)).toBeUndefined();
  });

  it('fails when the page has no lists', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow();
    expect(() => adapter.parse({}, config)).toThrow('missing');
  });
});
