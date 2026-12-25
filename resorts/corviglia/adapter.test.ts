import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('corviglia'), loadResortConfig('corviglia'));
const open = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];

describe('corviglia adapter', () => {
  it("agrees with the resort's own page: 21 of 23 lifts, and Muottas Muragl's funicular", () => {
    expect(open('lift')).toEqual([21 + 1, 23 + 1]);
    expect(open('run')).toEqual([22, 34]);
  });
});
