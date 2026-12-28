import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('are'), loadResortConfig('are'));
const count = (kind: string) => Object.fromEntries([...new Set(items.map((i) => i.sector))].map((s) => [s, items.filter((i) => i.sector === s && i.kind === kind).length]));

describe('are adapter', () => {
  it('reads every area', () => {
    expect(count('lift')).toEqual({ 'Åre By': 16, Högzon: 7, Björnen: 13, Duved: 12 });
    expect(count('run')).toEqual({ 'Åre By': 41, Högzon: 15, Björnen: 18, Duved: 19 });
  });

  it('gives every item an id of its own', () => {
    expect(new Set(items.map((i) => i.source_id)).size).toBe(items.length);
    expect(items.every((i) => i.source_id)).toBe(true);
  });
});
