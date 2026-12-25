import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('okemo');
const raw = loadFixtures('okemo');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('okemo adapter', () => {
  it('agrees with the totals the page itself shows', () => {
    expect(runs).toHaveLength(130);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(12);
    expect(lifts).toHaveLength(21);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(5);
  });

  it("compares opening times with Okemo's clock, not the Mountain Time the feed is stamped with", () => {
    // Built at 08:25 -07:00, which is 10:25 in Okemo, past this lift's opening time.
    expect(find('Evergreen Summit Express')).toMatchObject({ raw_status: 'Scheduled', status: 'unknown', hours: { opens: '10:00' } });
  });
});