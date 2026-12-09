import { describe, expect, it } from 'vitest';
import { carryForward } from './fetch-status.ts';
import type { ResortStatus } from './lib/types.ts';

const zero = { total: 0, matched: 0, open: 0, closed: 0 };
const status = (ok: boolean): ResortStatus => ({
  resort: 'r',
  ok,
  fetched_at: '2025-01-15T08:00:00Z',
  source: [],
  counts: { runs: zero, lifts: zero },
  items: [{ kind: 'run', source_name: 'A', status: 'open', osm_ids: ['way/1'], match: 'name' }],
  by_osm: {},
});

describe('a failed status fetch', () => {
  it('republishes the last good status with its original time and the failure attached', () => {
    const kept = carryForward(status(true), 'HTTP 503', '2025-01-15T10:00:00Z')!;
    expect(kept).toMatchObject({ ok: true, fetched_at: '2025-01-15T08:00:00Z', error: 'HTTP 503', failed_at: '2025-01-15T10:00:00Z' });
    expect(kept.items).toHaveLength(1);
  });

  it('has nothing to keep when there was no good status before', () => {
    expect(carryForward(null, 'x', 'y')).toBeNull();
    expect(carryForward(status(false), 'x', 'y')).toBeNull();
  });
});
