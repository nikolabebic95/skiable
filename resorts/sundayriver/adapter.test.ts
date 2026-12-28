import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('sundayriver'), loadResortConfig('sundayriver'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('sundayriver adapter', () => {
  it("agrees with the report's own totals, 40 of 144 trails and 12 of 19 lifts, without the 4 uphill routes and Starlight's open half", () => {
    expect([count('run', 'open'), count('run')]).toEqual([40 - 1 - 1, 144 - 4]);
    expect([count('lift', 'open'), count('lift')]).toEqual([12, 19]);
  });
});
