import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('stratton');
const items = adapter.parse(loadFixtures('stratton'), config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('stratton adapter', () => {
  // The report's total for Learning Areas is 1 of 3 trails, but it lists 4 of them, 2 open.
  it("agrees with the report's own totals: 25 of 99 trails, without the 17 glades and one learning run, and 8 of 14 lifts", () => {
    expect([count('run', 'open'), count('run')]).toEqual([25 + 1, 99 + 17 + 1]);
    expect([count('lift', 'open'), count('lift')]).toEqual([8, 14]);
  });

  it('leaves the uphill routes out', () => {
    expect(items.filter((i) => i.sector === 'Uphill Travel')).toEqual([]);
  });
});
