import { describe, expect, it } from 'vitest';
import { pirineu365Adapter } from './pirineu365.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { ItemKind, ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test' } as ResortConfig;
const adapter = pirineu365Adapter();
const item = (open_status: string, name = 'Eina') => ({ name, open_status });
const report = (runs: object[], lifts: object[], updated = '28/12/2026 08:30') => ({
  pirineu365: JSON.stringify({ data: { updated, skislopes: { items: runs }, skilifts: { items: lifts } } }),
});

describe('pirineu365 adapter', () => {
  // The totals are the ones the report itself gives.
  it.each([
    ['boitaull', [14, 43], [7, 10]],
    ['espot', [10, 22], [5, 5]],
    ['nuria', [7, 11], [5, 5]],
    ['portaine', [12, 25], [6, 7]],
    ['vallter', [3, 14], [3, 9]],
  ])('agrees with the totals of %s', (id, runs, lifts) => {
    const items = adapter.parse(loadFixtures(id), loadResortConfig(id));
    const count = (kind: ItemKind) => {
      const all = items.filter((i) => i.kind === kind);
      return [all.filter((i) => i.status === 'open').length, all.length];
    };
    expect([count('run'), count('lift')]).toEqual([runs, lifts]);
  });

  it("reads the states, and doesn't guess what a new one means", () => {
    const items = adapter.parse(report([item('open'), item('closed'), item('partial')], [item('open', ' Cabana Pastors ')]), config);
    expect(items.map((i) => [i.kind, i.source_name, i.status, i.raw_status])).toEqual([
      ['run', 'Eina', 'open', 'open'],
      ['run', 'Eina', 'closed', 'closed'],
      ['run', 'Eina', 'unknown', 'partial'],
      ['lift', 'Cabana Pastors', 'open', 'open'],
    ]);
  });

  it('throws when the runs or the lifts are missing', () => {
    expect(() => adapter.parse(report([], [item('open')]), config)).toThrow('test: no runs');
    expect(() => adapter.parse(report([item('open')], []), config)).toThrow('test: no lifts');
  });

  it("reads the report's own time, day first", () => {
    const at = (updated: string) => adapter.sourceChangedAt(report([], [], updated), config);
    expect(at('03/01/2027 08:05')).toBe('2027-01-03T08:05');
    expect(at('')).toBeUndefined();
  });
});
