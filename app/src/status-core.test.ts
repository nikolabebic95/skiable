import { describe, expect, it } from 'vitest';
import { annotate, featureStatus, freshness, lookupOrder, mergeResorts, needsRefresh, type ResortStatus, type SkiCollection, type StatusEntry } from './status-core.ts';

const NOW = Date.parse('2025-01-15T10:00:00Z');
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();

function entry(name: string, status: StatusEntry['status'], osm_ids: string[]): StatusEntry {
  return { kind: 'run', source_name: name, status, osm_ids, match: 'name' };
}

function statusOf(items: StatusEntry[], fetched_at = minutesAgo(5), ok = true): ResortStatus {
  const zero = { total: 0, matched: 0, open: 0, closed: 0 };
  return { resort: 'test', ok, fetched_at, source: [], counts: { runs: zero, lifts: zero }, items, by_osm: {} };
}

const fc = (osm: string[]): SkiCollection => ({
  type: 'FeatureCollection',
  features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [] }, properties: { osm } }],
});

describe('status join', () => {
  it('prefers way ids over route relations', () => {
    expect(lookupOrder(['relation/1', 'way/2', 'way/3'])).toEqual(['way/2', 'way/3', 'relation/1']);
    // The relation (a whole route) says closed, but this segment's own way is reported open.
    const s = statusOf([entry('Route', 'closed', ['relation/1']), entry('Segment', 'open', ['way/2'])]);
    expect(featureStatus(['relation/1', 'way/2'], s)).toBe('open');
    expect(featureStatus(['relation/1', 'way/9'], s)).toBe('closed');
  });

  it('draws the most open of several items reported for one feature', () => {
    const s = statusOf([entry('13a', 'closed', ['way/5']), entry('13b', 'open', ['way/5'])]);
    expect(featureStatus(['way/5'], s)).toBe('open');
  });

  it('is unknown when unmatched or when the source failed, but keeps drawing a good status however old', () => {
    const s = statusOf([entry('A', 'closed', ['way/1'])]);
    expect(featureStatus(['way/2'], s)).toBe('unknown');
    expect(featureStatus(['way/1'], statusOf(s.items, minutesAgo(5), false))).toBe('unknown');
    expect(annotate(fc(['way/1']), s).features[0].properties.st).toBe('closed');
    expect(annotate(fc(['way/1']), statusOf(s.items, minutesAgo(3 * 24 * 60))).features[0].properties.st).toBe('closed');
  });
});

describe('merging resorts', () => {
  const feature = (osm: string[], st: string, in_resort: boolean) => ({ type: 'Feature' as const, geometry: { type: 'LineString', coordinates: [] }, properties: { osm, st, in_resort } });
  const col = (...features: ReturnType<typeof feature>[]): SkiCollection => ({ type: 'FeatureCollection', features });

  it('keeps a feature shared by neighbouring resorts once, from the resort that reports it', () => {
    const merged = mergeResorts([
      { resort: 'a', fc: col(feature(['way/1'], 'unknown', false), feature(['way/2'], 'open', true)) },
      { resort: 'b', fc: col(feature(['way/1'], 'closed', true), feature(['way/2'], 'unknown', false)) },
    ]);
    expect(merged.features.map((f) => [f.properties.osm[0], f.properties.resort, f.properties.st])).toEqual([
      ['way/2', 'a', 'open'],
      ['way/1', 'b', 'closed'],
    ]);
  });

  it('prefers the resort the feature belongs to when neither reports it, and keeps all of its own copies', () => {
    const merged = mergeResorts([
      { resort: 'a', fc: col(feature(['way/1'], 'unknown', false)) },
      { resort: 'b', fc: col(feature(['way/1'], 'unknown', true), feature(['way/1'], 'unknown', true)) },
    ]);
    expect(merged.features.map((f) => f.properties.resort)).toEqual(['b', 'b']);
  });
});

describe('freshness', () => {
  it('classifies by age', () => {
    expect(freshness(undefined, NOW)).toBe('none');
    expect(freshness(statusOf([], minutesAgo(10), false), NOW)).toBe('unavailable');
    expect(freshness(statusOf([], minutesAgo(10)), NOW)).toBe('fresh');
    expect(freshness(statusOf([], minutesAgo(45)), NOW)).toBe('stale');
    expect(freshness(statusOf([], minutesAgo(12 * 60)), NOW)).toBe('expired');
  });

  it('allows a throttled resort its refresh interval before calling it stale', () => {
    const throttled = { ...statusOf([], minutesAgo(45)), refresh_minutes: 30 };
    expect(freshness(throttled, NOW)).toBe('fresh');
    expect(freshness({ ...throttled, fetched_at: minutesAgo(75) }, NOW)).toBe('stale');
  });

  it('refreshes only when older than 15 min and not checked in the last 2 min', () => {
    expect(needsRefresh(undefined, NOW, NOW)).toBe(true);
    expect(needsRefresh(statusOf([], minutesAgo(10)), 0, NOW)).toBe(false);
    expect(needsRefresh(statusOf([], minutesAgo(20)), 0, NOW)).toBe(true);
    expect(needsRefresh(statusOf([], minutesAgo(20)), NOW - 60_000, NOW)).toBe(false);
  });
});
