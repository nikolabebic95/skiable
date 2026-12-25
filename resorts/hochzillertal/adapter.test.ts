import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('hochzillertal'), loadResortConfig('hochzillertal'));

describe('hochzillertal adapter', () => {
  it('keeps the same number in Hochzillertal, Hochfügen and Spieljoch apart', () => {
    const id = (name: string) => items.find((i) => i.source_name === name)?.source_id;
    expect(id('1 Stephan Eberharter Goldpiste Tal')).toBe('1 R_23244');
    expect(id('1 Zillertal Shuttle Berg zu Tal')).toBe('1 R_23413');
    expect(id('1 Onkeljoch')).toBe('1 R_23616');
  });
});
