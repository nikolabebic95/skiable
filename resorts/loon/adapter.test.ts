import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('loon'), loadResortConfig('loon'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('loon adapter', () => {
  it("agrees with the report's own totals, 27 of 73 trails and 9 of 13 lifts, without the carpet that's open for lessons only", () => {
    expect([count('run', 'open'), count('run')]).toEqual([27, 73]);
    expect([count('lift', 'open'), count('lift')]).toEqual([9 - 1, 13]);
  });
});
