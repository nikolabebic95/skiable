import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('cerler'), loadResortConfig('cerler'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('cerler adapter', () => {
  it('agrees with the totals the page itself shows', () => {
    expect([count('run', 'open'), count('run')]).toEqual([19, 75]);
    expect([count('lift', 'open'), count('lift')]).toEqual([11, 19]);
  });
});
