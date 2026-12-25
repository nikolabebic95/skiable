import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('trysil'), loadResortConfig('trysil'));
const count = (kind: string) => Object.fromEntries([...new Set(items.map((i) => i.sector))].map((s) => [s, items.filter((i) => i.sector === s && i.kind === kind).length]));

describe('trysil adapter', () => {
  it('reads every area', () => {
    expect(count('lift')).toEqual({ Turistsenteret: 14, Skihytta: 8, 'Høyfjellssenteret/Fageråsen': 16, Høgegga: 2 });
    expect(count('run')).toEqual({ Turistsenteret: 24, Skihytta: 16, 'Høyfjellssenteret/Fageråsen': 26, Høgegga: 15 });
  });

  it('gives every item an id of its own', () => {
    expect(new Set(items.map((i) => i.source_id)).size).toBe(items.length);
    expect(items.every((i) => i.source_id)).toBe(true);
  });
});
