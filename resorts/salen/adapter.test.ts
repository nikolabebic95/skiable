import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('salen'), loadResortConfig('salen'));
const count = (kind: string) => Object.fromEntries([...new Set(items.map((i) => i.sector))].map((s) => [s, items.filter((i) => i.sector === s && i.kind === kind).length]));

describe('salen adapter', () => {
  it('reads every area', () => {
    expect(count('lift')).toEqual({ Lindvallen: 43, Högfjället: 14, Tandådalen: 26, Hundfjället: 21 });
    expect(count('run')).toEqual({ Lindvallen: 43, Högfjället: 9, Tandådalen: 31, Hundfjället: 27 });
  });

  it('gives every item an id of its own', () => {
    expect(new Set(items.map((i) => i.source_id)).size).toBe(items.length);
    expect(items.every((i) => i.source_id)).toBe(true);
  });
});
