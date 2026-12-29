import { describe, expect, it } from 'vitest';
import { resortMetrics, type MetricRow } from './metrics.ts';
import { kmText, summaryLines } from './resort-view.ts';
import type { ItemStatus, ResortStatus, SkiCollection, SkiFeature, SkiProps } from './status-core.ts';

/** A feature running north for `km`. */
function line(osm: string, km: number, props: Partial<SkiProps> = {}): SkiFeature {
  return {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: [[20, 43], [20, 43 + km / 111.195]] },
    properties: { osm: [osm], in_resort: true, uses: ['downhill'], conv: 'europe', ...props },
  };
}
const fc = (...features: SkiFeature[]): SkiCollection => ({ type: 'FeatureCollection', features });
const only = (runs: SkiFeature[], lifts: SkiFeature[] = []) => ({ runs: fc(...runs), lifts: fc(...lifts) });

function statusOf(...items: [ItemStatus, ...string[]][]): ResortStatus {
  const zero = { total: 0, matched: 0, open: 0, closed: 0 };
  return {
    resort: 'test',
    ok: true,
    fetched_at: '2025-01-15T10:00:00Z',
    source: [],
    counts: { runs: zero, lifts: zero },
    items: items.map(([status, ...osm_ids], i) => ({ kind: 'run', source_name: `Item ${i}`, status, osm_ids, match: 'name' })),
    by_osm: {},
  };
}

/** "name: open/closed/unknown runs, km/km/km", to compare rows at a glance. */
const text = (r: MetricRow) =>
  `${r.name}: ${r.count.open}/${r.count.closed}/${r.count.unknown}, ${[r.km.open, r.km.closed, r.km.unknown].map((n) => +n.toFixed(1)).join('/')} km`;

describe('resortMetrics', () => {
  it('splits runs by status and difficulty, easiest first, and never counts unknown as closed', () => {
    const m = resortMetrics(
      only([
        line('way/1', 3, { label: 'A', difficulty: 'advanced' }),
        line('way/2', 2, { label: 'B', difficulty: 'easy' }),
        line('way/3', 1, { label: 'C', difficulty: 'easy' }),
        line('way/4', 1, { label: 'D' }),
      ]),
      statusOf(['open', 'way/1'], ['closed', 'way/2']),
    );
    expect(text(m.runs.total)).toBe('All runs: 1/1/2, 3/2/2 km');
    expect(m.runs.rows.map(text)).toEqual(['Blue: 0/1/1, 0/2/1 km', 'Black: 1/0/0, 3/0/0 km', 'No difficulty given: 0/0/1, 0/0/1 km']);
  });

  it('counts a run split into pieces once, but its length by piece', () => {
    const m = resortMetrics(
      only([
        line('way/1', 3, { label: 'A', difficulty: 'intermediate' }),
        line('way/2', 1, { label: 'A', difficulty: 'easy' }),
        line('way/3', 1, { difficulty: 'intermediate' }), // unnamed, listed with way/1
        line('way/4', 1, { difficulty: 'intermediate' }), // unnamed and unlisted: length only
      ]),
      statusOf(['open', 'way/1', 'way/3'], ['closed', 'way/2']),
    );
    expect(m.runs.rows.map(text)).toEqual(['Blue: 0/0/0, 0/1/0 km', 'Red: 1/0/0, 4/0/1 km']);
    expect(text(m.runs.total)).toBe('All runs: 1/0/0, 4/1/1 km');
  });

  it("counts what the resort lists outside its area, but not the neighbours' runs", () => {
    const outside = { in_resort: false, difficulty: 'easy' };
    const m = resortMetrics(only([line('way/1', 1, { label: 'Listed', ...outside }), line('way/2', 5, { label: 'Neighbour', ...outside })]), statusOf(['open', 'way/1']));
    expect(text(m.runs.total)).toBe('All runs: 1/0/0, 1/0/0 km');
  });

  it('counts only what the ski map draws, and areas not at all', () => {
    const area: SkiFeature = { ...line('way/1', 1, { label: 'A' }), geometry: { type: 'Polygon', coordinates: [[[20, 43], [20, 43.1], [20.1, 43], [20, 43]]] } };
    const m = resortMetrics(only([area, line('way/2', 4, { label: 'Nordic', uses: ['nordic'] }), line('way/3', 1, { label: 'Both', uses: ['nordic', 'downhill'] })]), undefined);
    expect(text(m.runs.total)).toBe('All runs: 0/0/1, 0/0/1 km');
  });

  it("uses the region's difficulty names", () => {
    const m = resortMetrics(only([line('way/1', 1, { label: 'A', conv: 'north_america', difficulty: 'expert' }), line('way/2', 1, { label: 'B', conv: 'north_america', difficulty: 'easy' })]), undefined);
    expect(m.runs.rows.map((r) => r.name)).toEqual(['Green circle', 'Double black diamond']);
  });

  it('counts lifts by type, one mapped in pieces once and unnamed ones each', () => {
    const lift = (osm: string, liftType: string, label?: string) => line(osm, 1, { liftType, label });
    const m = resortMetrics(
      only([], [lift('way/1', 'platter'), lift('way/2', 'platter'), lift('way/3', 'funicular', 'F'), lift('way/4', 'funicular', 'F'), lift('way/5', 'new_type', 'N')]),
      statusOf(['open', 'way/4'], ['closed', 'way/1']),
    );
    expect(m.lifts.rows.map(text)).toEqual(['Funiculars: 1/0/0, 0/0/0 km', 'Platter lifts: 0/1/1, 0/0/0 km', 'Other lifts: 0/0/1, 0/0/0 km']);
    expect(text(m.lifts.total)).toBe('All lifts: 1/1/2, 0/0/0 km');
  });

  it('uses the status the map draws when a neighbour knows more', () => {
    const run = line('way/1', 1, { label: 'Shared' });
    const drawn = { ...run, properties: { ...run.properties, st: 'open' } };
    expect(resortMetrics(only([run]), undefined, [drawn]).runs.total.count).toEqual({ open: 1, closed: 0, unknown: 0 });
  });
});

describe('summary on the button', () => {
  it("says what's open, also when that's nothing, and only what there is when no status is known", () => {
    const data = only([line('way/1', 12.4, { label: 'A' })], [line('way/2', 1, { label: 'L' })]);
    expect(summaryLines(resortMetrics(data, statusOf(['open', 'way/1', 'way/2'])))).toEqual(['12 km open', '1 lift open']);
    expect(summaryLines(resortMetrics(data, statusOf(['closed', 'way/1', 'way/2'])))).toEqual(['0 km open', '0 lifts open']);
    expect(summaryLines(resortMetrics(data, undefined))).toEqual(['12 km of runs', '1 lift']);
  });

  it('rounds lengths without losing short ones', () => {
    expect([0.04, 0.35, 9.94, 9.96, 154.6].map(kmText)).toEqual(['<0.1 km', '0.3 km', '9.9 km', '10 km', '155 km']);
  });
});
