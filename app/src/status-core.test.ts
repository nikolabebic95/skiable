import { describe, expect, it } from 'vitest';
import {
  annotate,
  featureHours,
  featureStatus,
  copyTime,
  freshness,
  hoursText,
  hoursUsable,
  lookupOrder,
  mergeResorts,
  needsRefresh,
  openChipText,
  resortClosing,
  resortsInView,
  type ResortStatus,
  type SkiCollection,
  type StatusEntry,
} from './status-core.ts';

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

describe('resorts in view', () => {
  const at = (id: string, bbox: [number, number, number, number]) => ({ id, bbox });
  const alps = at('alps', [12, 47, 12.4, 47.4]);
  const whistler = at('whistler', [-123, 50, -122.8, 50.2]);
  const ids = (view: [number, number, number, number]) => resortsInView([alps, whistler], view).map((r) => r.id);

  it('takes resorts partly on screen, around the whole screen, or just off it, and no others', () => {
    expect(ids([12.3, 47.3, 12.7, 47.7])).toEqual(['alps']);
    expect(ids([12.1, 47.1, 12.2, 47.2])).toEqual(['alps']);
    expect(ids([12.45, 47, 12.85, 47.4])).toEqual(['alps']);
    expect(ids([12.6, 47, 13, 47.4])).toEqual([]);
    expect(ids([12, 47.6, 12.4, 48])).toEqual([]);
  });

  it('finds resorts on a repeated copy of the world', () => {
    expect(ids([236.9, 50, 237.3, 50.4])).toEqual(['whistler']);
  });
});

describe('freshness', () => {
  it('classifies by age', () => {
    expect(freshness(undefined, NOW)).toBe('none');
    expect(freshness(statusOf([], minutesAgo(10), false), NOW)).toBe('unavailable');
    expect(freshness(statusOf([], minutesAgo(10)), NOW)).toBe('fresh');
    expect(freshness(statusOf([], minutesAgo(45)), NOW)).toBe('stale');
    expect(freshness(statusOf([], minutesAgo(12 * 60)), NOW)).toBe('expired');
    expect(freshness({ ...statusOf([], minutesAgo(12 * 60)), no_source: true }, NOW)).toBe('no-source');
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

describe('a status kept for the night', () => {
  const kept = { ...statusOf([], '2025-01-15T13:47:00Z'), kept: { since: '2025-01-15T16:17:00Z', until: '2025-01-16T07:00:00Z' } };

  it('is neither fresh nor old until the morning, then as old as it is', () => {
    expect(freshness(kept, Date.parse('2025-01-16T06:59:00Z'))).toBe('kept');
    expect(freshness(kept, Date.parse('2025-01-16T07:00:00Z'))).toBe('expired');
  });

  it('replaces the evening status a phone already has, and gives way to the next one', () => {
    const evening = statusOf([], '2025-01-15T15:47:00Z');
    const morning = statusOf([], '2025-01-16T07:17:00Z');
    expect(copyTime(kept)).toBeGreaterThan(copyTime(evening));
    expect(copyTime(morning)).toBeGreaterThan(copyTime(kept));
  });
});

describe('operating hours', () => {
  // NOW is 11:00 in Vienna.
  const at = (hhmm: string) => Date.parse(`2025-01-15T${hhmm}:00+01:00`);
  const withHours = (items: StatusEntry[], fetched_at = minutesAgo(5)): ResortStatus => ({
    ...statusOf(items, fetched_at),
    timezone: 'Europe/Vienna',
    hours: [{ opens: '08:30', closes: '16:00' }, { sector: 'Glacier', opens: '08:00', closes: '16:30' }],
  });
  const lift = (osm: string, extra: Partial<StatusEntry> = {}): StatusEntry => ({ ...entry(osm, 'open', [osm]), kind: 'lift', ...extra });

  it('uses hours only on the local day they were fetched', () => {
    expect(hoursUsable(withHours([]), NOW)).toBe(true);
    // Fetched 23:30 Vienna the day before: a different local day, though under 12 h old.
    expect(hoursUsable(withHours([], '2025-01-14T22:30:00Z'), NOW)).toBe(false);
    expect(hoursUsable({ ...withHours([]), timezone: undefined }, NOW)).toBe(false);
  });

  it("takes an item's own hours, else its sector's, else the resort-wide ones, and the widest over a feature's items", () => {
    const s = withHours([
      lift('way/1', { hours: { opens: '09:00', closes: '15:30', last_ascent: '15:15' } }),
      lift('way/2', { sector: 'Glacier' }),
      lift('way/3', { sector: 'Elsewhere' }),
      lift('way/4', { hours: { opens: '08:45', closes: '15:00' } }),
      { ...lift('way/4'), source_name: 'way/4b', hours: { opens: '09:15', closes: '16:15' } },
    ]);
    expect(featureHours(['way/1'], s)).toEqual({ hours: { opens: '09:00', closes: '15:30', last_ascent: '15:15' }, resortWide: false });
    expect(featureHours(['way/2'], s)).toEqual({ hours: expect.objectContaining({ opens: '08:00', closes: '16:30' }), resortWide: true });
    expect(featureHours(['way/3'], s)?.hours).toEqual({ opens: '08:30', closes: '16:00' });
    expect(featureHours(['way/4'], s)?.hours).toEqual({ opens: '08:45', closes: '16:15' });
    expect(featureHours(['way/9'], s)).toBeUndefined();
  });

  it('never changes how a feature is drawn by the time of day', () => {
    const s = withHours([lift('way/1')]);
    expect(annotate(fc(['way/1']), s).features[0].properties).toEqual({ osm: ['way/1'], st: 'open' });
  });

  it('words the chip, the hours line and the resort closing time', () => {
    const h = { opens: '08:30', closes: '16:00', last_ascent: '15:45' };
    expect(openChipText(h, 7 * 60)).toBe('Opens 08:30');
    expect(openChipText(h, 11 * 60)).toBe('Open until 16:00');
    expect(openChipText(h, 15 * 60 + 35)).toBe('Open until 16:00');
    expect(openChipText(h, 16 * 60)).toBe('Open today · until 16:00');
    expect(hoursText(h)).toBe('08:30–16:00 · last ascent 15:45');
    expect(hoursText({ ...h, last_ascent: '16:00' })).toBe('08:30–16:00');
    expect(resortClosing(withHours([]), at('15:20'))).toEqual({ opens: '08:00', closes: '16:30', minutesLeft: 70, phase: 'open' });
    expect(resortClosing(withHours([]), at('16:05'))?.phase).toBe('closing');
    expect(resortClosing({ ...withHours([]), hours: undefined }, NOW)).toBeUndefined();
  });
});
