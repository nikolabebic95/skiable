import { describe, expect, it } from 'vitest';
import { carryForward, withinInterval } from './fetch-status.ts';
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

describe('a resort with min_interval_minutes', () => {
  const now = Date.parse('2025-01-15T08:00:00Z');
  it('republishes a good status younger than the interval (minus a 5 min margin for cron jitter)', () => {
    expect(withinInterval(status(true), 30, now + 20 * 60_000)).toBe(true);
    expect(withinInterval(status(true), 30, now + 26 * 60_000)).toBe(false);
  });

  it('fetches when there is no interval, no good status, or the last fetch failed', () => {
    expect(withinInterval(status(true), undefined, now)).toBe(false);
    expect(withinInterval(status(false), 30, now)).toBe(false);
    expect(withinInterval(null, 30, now)).toBe(false);
    expect(withinInterval({ ...status(true), failed_at: '2025-01-15T08:05:00Z' }, 30, now + 10 * 60_000)).toBe(false);
  });
});