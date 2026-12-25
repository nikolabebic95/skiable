import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('corvatschdiavolezza'), loadResortConfig('corvatschdiavolezza'));

describe('corvatschdiavolezza adapter', () => {
  it("agrees with the resort's own page on both mountains", () => {
    const openIn = (sector: string, kind: string) => items.filter((i) => i.sector === sector && i.kind === kind && i.status === 'open').length;
    expect([openIn('Corvatsch-Furtschellas', 'lift'), openIn('Corvatsch-Furtschellas', 'run')]).toEqual([13, 18]);
    expect([openIn('Diavolezza-Lagalb', 'lift'), openIn('Diavolezza-Lagalb', 'run')]).toEqual([1, 0]);
  });

  it('keeps pistes with the same number on the two mountains apart', () => {
    expect(new Set(items.map((i) => i.source_id)).size).toBe(items.length);
  });
});
