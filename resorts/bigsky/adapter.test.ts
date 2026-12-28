import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('bigsky'), loadResortConfig('bigsky'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('bigsky adapter', () => {
  it("agrees with the report's own totals: 266 of 318 trails and 31 of 40 lifts", () => {
    expect([count('run', 'open'), count('run')]).toEqual([266, 318]);
    expect([count('lift', 'open'), count('lift')]).toEqual([31, 40]);
  });

  it('leaves the lifts that are only scheduled unknown', () => {
    expect(count('lift', 'unknown')).toBe(8);
  });
});
