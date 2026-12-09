import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('moelltal');
const fixtures = loadFixtures('moelltal');
const items = adapter.parse(fixtures, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('moelltal adapter', () => {
  it('reads every lift and slope row', () => {
    expect(lifts).toHaveLength(8);
    expect(runs).toHaveLength(16);
    expect(items.every((i) => i.source_id)).toBe(true);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps status and keeps lift letters and piste numbers as ids', () => {
    expect(lifts.find((l) => l.source_id === 'A')).toMatchObject({ source_name: 'Mölltaler Gletscher Express', status: 'open' });
    expect(lifts.find((l) => l.source_id === 'C')).toMatchObject({ source_name: 'Sesselbahn Gletscher Jet', status: 'closed', raw_status: 'Closed' });
    expect(runs.find((r) => r.source_id === '10')).toMatchObject({ source_name: 'Eissee-FIS', status: 'open' });
    expect(runs.find((r) => r.source_id === '1')).toMatchObject({ source_name: 'Schareck 1', status: 'closed' });
    expect(runs.find((r) => r.source_id === '16')).toMatchObject({ source_name: 'Anfängergelände', status: 'open' });
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(4);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(5);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ lifts: fixtures.lifts }, config)).toThrow(/missing "runs"/);
    expect(() => adapter.parse({ ...fixtures, lifts: '<html></html>' }, config)).toThrow(/no table#lanovky_table/);
    expect(() => adapter.parse({ ...fixtures, runs: '<table id="zjazdovky_table"><tbody></tbody></table>' }, config)).toThrow(/no runs/);
  });
});
