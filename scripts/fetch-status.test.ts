import { describe, expect, it } from 'vitest';
import { attention, carryForward, lastItemsOf, resortHours, undated, withinInterval } from './fetch-status.ts';
import { sourceTime } from './lib/hours.ts';
import type { Hours, HoursPeriod, ResortConfig, ResortStatus, SourceItem, StatusAdapter } from './lib/types.ts';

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

describe('a failed optional source', () => {
  it("doesn't bring back an item that another source has now", () => {
    const item = (source_name: string) => ({ kind: 'run' as const, source_name, status: 'open' as const, source_key: 'report' });
    const prev = { ...status(true), items: ['A', 'B'].map((n) => ({ ...item(n), osm_ids: ['way/1'], match: 'name' as const })) };
    expect(lastItemsOf(['report'], prev, [{ kind: 'run', source_name: 'A', status: 'closed' }])).toEqual([item('B')]);
    expect(lastItemsOf(['hours'], prev, [])).toEqual([]);
  });
});

describe('attention', () => {
  const hoursAfter = (h: number) => Date.parse('2025-01-15T08:00:00Z') + h * 3_600_000;

  const changed = (h: number) => ({ ...status(true), source_updated_at: new Date(hoursAfter(h)).toISOString() });

  it('flags a status over 3 hours old, and a source that has not changed for 2 days, with since when', () => {
    const now = hoursAfter(2);
    const since = status(true).fetched_at;
    expect(attention(status(true), now)).toEqual({});
    expect(attention({ ...status(true), failed_at: since }, now)).toEqual({});
    expect(attention({ ...status(true), failed_at: since }, hoursAfter(4))).toEqual({ attention: expect.stringContaining('keeps failing, so the map shows an old status'), attention_since: since });
    expect(attention(status(true), hoursAfter(4))).toEqual({ attention: expect.stringContaining('with old data'), attention_since: since });
    expect(attention(changed(-27), now)).toEqual({});
    expect(attention(changed(-50), now)).toEqual({ attention: expect.stringContaining('may be frozen'), attention_since: '2025-01-13T06:00:00.000Z' });
    expect(attention({ ...status(false), failing_since: '2025-01-10T08:00:00Z' }, now)).toEqual({ attention: expect.stringContaining('no status to show'), attention_since: '2025-01-10T08:00:00Z' });
  });

  it('says when a frozen source would go unnoticed', () => {
    const adapter: StatusAdapter = { parse: () => [] };
    const dated: StatusAdapter = { ...adapter, sourceChangedAt: () => undefined };
    expect(undated(adapter, status(true))).toContain("doesn't say when");
    expect(undated(dated, status(true))).toContain("couldn't read");
    expect(undated(dated, changed(0))).toBeUndefined();
    expect(undated({ ...dated, undatedPart: 'the Swiss side' }, changed(0))).toBe('no update time for the Swiss side');
  });

  it("reads a source's time without an offset in the resort's timezone", () => {
    const utc = Date.parse('2026-12-25T13:50:37Z');
    expect(sourceTime('2026-12-25T14:50:37', 'Europe/Vienna')).toBe(utc);
    expect(sourceTime('2026-12-25T13:50:37.000Z', 'Europe/Vienna')).toBe(utc);
    expect(sourceTime('-', 'Europe/Vienna')).toBeNaN();
  });
});

describe('resortHours', () => {
  const config = { id: 'r', timezone: 'Europe/Vienna' } as ResortConfig;
  const lift = (name: string, hours?: Hours): SourceItem => ({ kind: 'lift', source_name: name, status: 'open', ...(hours ? { hours } : {}) });
  // 23:30 UTC on 14 Jan is already 15 Jan in Vienna.
  const now = new Date('2025-01-14T23:30:00Z');
  const adapter = (periods: HoursPeriod[]): StatusAdapter => ({ parse: () => [], hours: () => periods });

  it('prefers the source, then resort.yaml, then the items, picking the periods for the local date', () => {
    const src = adapter([{ opens: '09:00', closes: '16:00', from: '2025-01-15' }, { opens: '08:00', closes: '17:00', to: '2025-01-14' }]);
    expect(resortHours(config, src, {}, [], now)).toEqual({ hours: [{ opens: '09:00', closes: '16:00' }], hours_basis: 'source' });
    const withConfig = { ...config, hours: { source: { name: 'n', url: 'u' }, periods: [{ opens: '08:30', closes: '16:30' }] } };
    expect(resortHours(withConfig, adapter([]), {}, [], now)).toMatchObject({ hours_basis: 'config', hours: [{ opens: '08:30' }] });
    const items = [lift('A', { opens: '08:30', closes: '16:00' }), lift('B', { opens: '09:00', closes: '16:30' })];
    expect(resortHours(config, { parse: () => [] }, {}, items, now)).toEqual({ hours: [{ opens: '08:30', closes: '16:30' }], hours_basis: 'derived' });
    expect(resortHours(config, { parse: () => [] }, {}, [lift('A')], now)).toEqual({});
  });

  it('gives item-specific periods to the matching items only', () => {
    const items = [lift('Millennium-Express Sektion I'), lift('Other'), lift('Own', { opens: '07:00', closes: '15:00' })];
    const src = adapter([
      { opens: '09:00', closes: '16:00' },
      { opens: '08:30', closes: '16:30', item: 'Millennium-Express' },
      { opens: '06:00', closes: '18:00', item: 'Own' },
    ]);
    expect(resortHours(config, src, {}, items, now).hours).toEqual([{ opens: '09:00', closes: '16:00' }]);
    expect(items.map((i) => i.hours?.closes)).toEqual(['16:30', undefined, '15:00']);
  });

  it('only warns when the adapter cannot read hours', () => {
    const broken: StatusAdapter = { parse: () => [], hours: () => { throw new Error('boom'); } };
    expect(resortHours(config, broken, {}, [], now)).toEqual({});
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