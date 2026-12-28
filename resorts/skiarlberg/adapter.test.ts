import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('skiarlberg');
const raw = loadFixtures('skiarlberg');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const count = (list: typeof items, status: string) => list.filter((i) => i.status === status).length;

describe('skiarlberg adapter', () => {
  it('reads every lift and run', () => {
    expect([count(lifts, 'open'), count(lifts, 'closed'), lifts.length]).toEqual([73, 12, 85]);
    expect([count(runs, 'open'), count(runs, 'closed'), runs.length]).toEqual([134, 70, 205]);
    expect(runs.find((r) => r.status === 'unknown')).toMatchObject({ source_name: 'Paulis Abenteuerland', raw_status: 'Unknown' });
  });

  it('uses the piste number as the id, with the map id where two runs share a number', () => {
    expect(runs.find((r) => r.source_id === '50')).toMatchObject({ source_name: '50 Zammermoos - St. Anton', status: 'open' });
    expect(runs.filter((r) => r.source_id?.startsWith('274')).map((r) => [r.source_id, r.status]).sort()).toEqual([
      ['274 R_41837', 'open'], ['274 R_41870', 'closed'],
    ]);
    const ids = items.map((i) => `${i.kind}:${i.source_id ?? i.source_name}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('names the ski route the site leaves without a name', () => {
    expect(runs.find((r) => r.source_id === '310')).toMatchObject({ source_name: '310 Nesslegg - Schröcken', status: 'open' });
  });

  it('reads the hours of each lift, but not a range past midnight', () => {
    expect(lifts.find((l) => l.source_name === 'Rendlbahn')?.hours).toEqual({ opens: '08:45', closes: '16:15' });
    expect(lifts.find((l) => l.source_name === 'Bergbahn Lech-Oberlech')?.hours).toBeUndefined();
  });

  it('fails when a table is missing or empty', () => {
    expect(() => adapter.parse({ runs: raw.runs }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ ...raw, runs: '{"success":true,"html":"<table></table>"}' }, config)).toThrow(/no runs/);
  });
});
