import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('steamboat');
const raw = loadFixtures('steamboat');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('steamboat adapter', () => {
  it("agrees with the report's own totals: 78 of 184 trails and 17 of 23 lifts", () => {
    // The report counts Yoo Hoo, of which only the lower part is open, and leaves out the 3 parks.
    expect([count('run', 'open') + 1, count('run')]).toEqual([78, 184 + 3]);
    expect(find('Yoo Hoo')).toMatchObject({ status: 'unknown', basis: 'only the lower part is open' });
    // It counts the two halves of the Wild Blue Gondola as one lift.
    expect([count('lift', 'open'), count('lift')]).toEqual([17 + 1, 23 + 1]);
  });

  it('leaves out the backcountry gates and snowshoe trails', () => {
    expect(items.filter((i) => /Gates|Snowshoe/.test(i.sector ?? ''))).toEqual([]);
  });
});
