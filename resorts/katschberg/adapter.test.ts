import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('katschberg'), loadResortConfig('katschberg'));

describe('katschberg adapter', () => {
  it('gives no number to 28 and 28a, which the feed swaps', () => {
    const swapped = items.filter((i) => /karabfahrt|kar-steilhang/i.test(i.source_name));
    expect(swapped).toHaveLength(2);
    expect(swapped.map((i) => i.source_id)).not.toContain('28');
    expect(swapped.map((i) => i.source_id)).not.toContain('28a');
  });
});
