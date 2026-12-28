import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('serfausfissladis');
const raw = loadFixtures('serfausfissladis');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const count = (list: typeof items, status: string) => list.filter((i) => i.status === status).length;

describe('serfausfissladis adapter', () => {
  it('reads every lift and run', () => {
    expect([count(lifts, 'open'), lifts.length]).toEqual([37, 37]);
    expect([count(runs, 'open'), count(runs, 'closed'), runs.length]).toEqual([84, 23, 107]);
  });

  it('uses the piste number as the id', () => {
    expect(runs.find((r) => r.source_id === '1')).toMatchObject({ source_name: '1 Ladisabfahrt' });
    expect(runs.find((r) => r.source_name === 'FIS-Strecke')).not.toHaveProperty('source_id');
    const ids = items.map((i) => `${i.kind}:${i.source_id ?? i.source_name}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('counts a run in preparation as closed', () => {
    const preparing = runs.filter((r) => r.raw_status === 'In Vorbereitung');
    expect(preparing.map((r) => r.status)).toEqual(['closed']);
  });

  it("takes only the runs from the kids' tab, and leaves out the village underground", () => {
    expect(raw.official).toContain('U-Bahn Serfaus');
    expect(lifts.some((l) => l.source_name === 'U-Bahn Serfaus')).toBe(false);
    expect(runs.slice(-3).map((r) => r.source_name).sort()).toEqual([
      '4 Bertas Home Run', 'Familienabfahrt Bärenpiste', 'Murmlis Familienpiste',
    ]);
  });

  it('reads the hours of each lift', () => {
    expect(lifts.find((l) => l.source_name === 'Almbahn')?.hours).toEqual({ opens: '08:45', closes: '16:00' });
  });

  it('gives an unknown state as unknown, and fails when a table is missing', () => {
    const odd = adapter.parse({ official: raw.official.replace('Geöffnet', 'Windstopp') }, config);
    expect(odd[0]).toMatchObject({ status: 'unknown', raw_status: 'Windstopp' });
    expect(() => adapter.parse({ official: raw.official.replace('nav-slope', 'x') }, config)).toThrow(/nav-slope/);
  });
});
