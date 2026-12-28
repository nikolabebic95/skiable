import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('deervalley');
const raw = loadFixtures('deervalley');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('deervalley adapter', () => {
  it("accounts for the report's own totals: 110 of 209 trails and 27 of 32 lifts", () => {
    // The report counts the partly open and "Groomer's Choice" runs as open, and leaves out 25 runs, 7 of them open.
    expect([count('run', 'open'), count('run', 'unknown')]).toEqual([109, 8]);
    expect(count('run', 'open') + count('run', 'unknown')).toBe(110 + 7);
    expect(count('run')).toBe(209 + 25);
    // It counts the East Village Gondola once; the feed lists its mid station too.
    expect([count('lift', 'open'), count('lift')]).toEqual([27 + 1, 32 + 1]);
  });

  it("doesn't call a run open when only part of it is, or when it's up to the groomers", () => {
    expect(find("Stein's Way")).toMatchObject({ status: 'unknown', basis: 'only the lower part is open' });
    expect(find('Nabob')).toMatchObject({ status: 'unknown', basis: 'only the upper part is open' });
    expect(find('Solid Muldoon')).toMatchObject({ status: 'unknown', basis: 'listed as "Groomer\'s Choice", not as open or closed' });
  });
});
