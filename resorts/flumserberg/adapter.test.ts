import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('flumserberg'), loadResortConfig('flumserberg'));
const open = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];

describe('flumserberg adapter', () => {
  it("agrees with the resort's own page: 14 of 17 lifts", () => {
    expect(open('lift')).toEqual([14, 17]);
    expect(open('run')).toEqual([44, 54]);
  });
});
