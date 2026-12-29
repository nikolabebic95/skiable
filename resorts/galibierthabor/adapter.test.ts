import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('galibierthabor'), loadResortConfig('galibierthabor'));
const count = (kind: string, sector: string) => items.filter((i) => i.kind === kind && i.sector === sector).length;

describe('galibierthabor adapter', () => {
  it('reads the runs and lifts of both stations, all closed at night', () => {
    expect([count('run', 'Valmeinier'), count('run', 'Valloire')]).toEqual([45, 47]);
    expect([count('lift', 'Valmeinier'), count('lift', 'Valloire')]).toEqual([15, 15]);
    expect(new Set(items.map((i) => i.status))).toEqual(new Set(['closed']));
  });
});
