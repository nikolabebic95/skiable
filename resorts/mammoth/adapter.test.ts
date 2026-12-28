import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('mammoth');
const raw = loadFixtures('mammoth');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('mammoth adapter', () => {
  it("agrees with the report's own totals: 168 of 181 trails, which miss three at Main Lodge, and 25 lifts", () => {
    expect([count('run', 'open'), count('run')]).toEqual([168 + 1, 181 + 3]);
    expect(count('lift')).toBe(25);
  });

  it("doesn't call a lift open before it reports so, as the feed has no opening times", () => {
    expect([count('lift', 'unknown'), count('lift', 'closed'), count('lift', 'open')]).toEqual([24, 1, 0]);
    expect(find('Broadway Express 1')).toMatchObject({ status: 'unknown', basis: 'expected, but not reported open yet' });
    expect(adapter.hours(raw, config)).toEqual([]);
  });

  it('leaves out the uphill routes', () => {
    expect(items.filter((i) => /uphill/i.test(i.source_name))).toEqual([]);
  });
});
