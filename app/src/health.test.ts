import { describe, expect, it } from 'vitest';
import type { StatusSummary } from '../../scripts/lib/types.ts';
import { statusHealth } from './health.ts';

const now = Date.parse('2026-12-25T18:00:00Z');
const zero = { total: 0, matched: 0, open: 0, closed: 0 };
const entry = (resort: string, over: Partial<StatusSummary> = {}): StatusSummary => ({ resort, ok: true, fetched_at: '2026-12-25T17:47:00Z', counts: { runs: zero, lifts: zero }, ...over });
const resorts = ['fine', 'frozen', 'failing', 'retry', 'undated', 'gone', 'mapOnly'].map((id) => ({ id, name: id }));

describe('statusHealth', () => {
  it('lists what needs attention, longest first, and leaves healthy resorts out', () => {
    const health = statusHealth(
      resorts,
      {
        generated_at: '2026-12-25T17:47:00Z',
        resorts: [
          entry('fine'),
          entry('failing', { ok: false, error: 'HTTP 503', attention: 'keeps failing', attention_since: '2026-12-25T10:00:00Z' }),
          entry('frozen', { attention: 'may be frozen', attention_since: '2026-12-20T10:00:00Z', undated: 'no update time for the lifts' }),
          entry('retry', { ok: false, error: 'HTTP 503' }),
          entry('undated', { undated: "doesn't say" }),
          entry('mapOnly', { no_source: true }),
        ],
      },
      now,
    );
    expect(health.problems.map((r) => [r.name, r.since, r.error])).toEqual([
      ['gone', undefined, undefined],
      ['frozen', '2026-12-20T10:00:00Z', undefined],
      ['failing', '2026-12-25T10:00:00Z', 'HTTP 503'],
    ]);
    expect(health.retrying.map((r) => r.name)).toEqual(['retry']);
    expect(health.undated.map((r) => r.name)).toEqual(['undated']);
    expect(health.noSource).toBe(1);
    expect(health.stoppedSince).toBeUndefined();
  });

  it('says when the status job itself has stopped', () => {
    const at = '2026-12-25T14:00:00Z';
    expect(statusHealth([], { generated_at: at, resorts: [] }, now).stoppedSince).toBe(at);
  });
});
