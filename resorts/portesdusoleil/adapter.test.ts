import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('portesdusoleil'), loadResortConfig('portesdusoleil'));
const find = (id: string) => items.find((i) => i.source_id === id);

describe('portesdusoleil adapter', () => {
  it('gives every run and lift its own key', () => {
    expect([items.filter((i) => i.kind === 'run').length, items.filter((i) => i.kind === 'lift').length]).toEqual([259, 171]);
    expect(new Set(items.map((i) => i.source_id)).size).toBe(items.length);
  });

  it('keeps runs with the same name in different villages apart', () => {
    expect(items.filter((i) => /^m[eé]l[eè]zes$/i.test(i.source_name)).map((i) => i.source_id).sort()).toEqual(['R_58710', 'R_59170']);
  });

  it("leaves out the stale second copy of Saint-Jean-d'Aulps and keeps the current one", () => {
    expect(items.filter((i) => /^graydon rouge$/i.test(i.source_name)).map((i) => i.source_id)).toEqual(['R_67418']);
    expect(find('L_59488')).toBeUndefined();
    expect(find('L_67392')?.source_name.toLowerCase()).toBe('graydon');
  });

  it('drops lift types and SUPERIEURE from names', () => {
    expect(find('L_58662')?.source_name).toBe('LAC-INTRETS');
    expect(find('L_58785')?.source_name).toMatch(/^(l'|l’)?echo alpin$/i);
    expect(find('R_58817')?.source_name).toBe('LA COMBE');
  });
});
