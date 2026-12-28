import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('kimberley');
const raw = loadFixtures('kimberley');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('kimberley adapter', () => {
  it("agrees with the run list's own totals", () => {
    const totals = JSON.parse(raw.runs) as { runsTotal: string; runsOpen: string };
    expect(runs).toHaveLength(Number(totals.runsTotal));
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(Number(totals.runsOpen));
  });

  it('gives every lift its own hours, also those open at night', () => {
    expect(lifts.map((l) => [l.source_name, l.status, l.hours?.closes])).toEqual([
      ['NORTHSTAR EXPRESS QUAD', 'open', '21:00'],
      ['EASTER', 'open', '15:50'],
      ['TAMARACK', 'open', '16:10'],
      ['OWL T-BAR', 'open', '21:00'],
      ['OWLETTE MAGIC CARPET', 'open', '21:00'],
    ]);
  });

  it('dates the report by the run list', () => {
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T06:39:46');
  });
});
