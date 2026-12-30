import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('snowspace');
const raw = loadFixtures('snowspace');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('snowspace adapter', () => {
  it('reads Flachau, Wagrain, St. Johann and Hahnbaum, without Flachauwinkl-Kleinarl and Zauchensee', () => {
    const count = (sector: string) => [lifts, runs].map((l) => l.filter((i) => i.sector === sector).length);
    expect(['Flachau', 'Wagrain', 'St. Johann', 'Hahnbaum'].map(count)).toEqual([[15, 18], [22, 29], [11, 18], [2, 3]]);
    expect([open(lifts), open(runs)]).toEqual([44, 47]);
    expect(lifts.filter((l) => l.source_name === 'Panorama Link')).toHaveLength(1);
  });

  it('keeps apart the blue and the red run of the same name', () => {
    expect(runs.filter((r) => /^3[15] /.test(r.source_name)).map((r) => r.source_name).sort()).toEqual([
      '31 Hirschkogel (blue)', '31 Hirschkogel (red)', '35 Obergass (blue)', '35 Obergass (red)',
    ]);
  });

  it('adds the red 36 from Ski amadé, which the resort leaves out', () => {
    const run = (name: string) => runs.filter((r) => r.source_name === name).map((r) => [r.sector, r.status]);
    expect(run('36 Talabfahrt Alpendorf')).toEqual([['St. Johann', 'open']]);
    expect(run('36 Talabfahrt Alpendorf (red)')).toEqual([['St. Johann', 'closed']]);
  });

  it('throws when an area is gone', () => {
    expect(() => adapter.parse({ ...raw, status: raw.status!.replaceAll('Alpendorf Gondelbahn', 'New name') }, config)).toThrow(/St\. Johann/);
  });
});
