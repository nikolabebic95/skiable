import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('vemdalen'), loadResortConfig('vemdalen'));
const count = (kind: string) => Object.fromEntries([...new Set(items.map((i) => i.sector))].map((s) => [s, items.filter((i) => i.sector === s && i.kind === kind).length]));

describe('vemdalen adapter', () => {
  it('reads every area', () => {
    expect(count('lift')).toEqual({ Vemdalsskalet: 13, Björnrike: 15, Klövsjö: 16 });
    expect(count('run')).toEqual({ Vemdalsskalet: 26, Björnrike: 20, Klövsjö: 22 });
  });

  it('gives every item an id of its own', () => {
    expect(new Set(items.map((i) => i.source_id)).size).toBe(items.length);
    expect(items.every((i) => i.source_id)).toBe(true);
  });
});
