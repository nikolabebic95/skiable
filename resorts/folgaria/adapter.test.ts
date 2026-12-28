import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('folgaria');
const raw = loadFixtures('folgaria');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('folgaria adapter', () => {
  it('reads the lifts and runs of both areas', () => {
    expect([lifts.length, open(lifts)]).toEqual([40, 38]);
    expect([runs.length, open(runs)]).toEqual([86, 70]);
    expect(items.find((i) => i.source_name === 'Vezzena - Virgo Maria')).toMatchObject({ kind: 'lift', status: 'open', sector: 'Lavarone' });
  });

  it('leaves an unfamiliar state unknown', () => {
    const odd = { ...raw, lifts_lavarone: raw.lifts_lavarone.replace('statusicon opened', 'statusicon paused') };
    expect(adapter.parse(odd, config).filter((i) => i.status === 'unknown')).toHaveLength(1);
  });

  it('reads the pages the same with Windows line endings', () => {
    const crlf = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.replace(/\r?\n/g, '\r\n')]));
    expect(adapter.parse(crlf, config)).toEqual(items);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ ...raw, runs_lavarone: '<html></html>' }, config)).toThrow(/runs_lavarone/);
  });
});
