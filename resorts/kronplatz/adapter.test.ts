import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('kronplatz');
const items = adapter.parse(loadFixtures('kronplatz'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const named = (name: string) => items.filter((i) => i.source_name === name);

describe('kronplatz adapter', () => {
  it('reads every lift and slope, with the official number from the title as id', () => {
    expect(lifts).toHaveLength(32);
    expect(runs).toHaveLength(51);
    expect(items.every((i) => i.source_id)).toBe(true);
    expect(named('106 Korer')[0]).toMatchObject({ kind: 'lift', source_id: '106', status: 'open' });
    expect(named('32R Nordica Arena Pre da Peres')[0]).toMatchObject({ kind: 'run', source_id: '32R', status: 'open' });
    expect(named('0 Lumen')[0]?.source_id).toBe('0');
  });

  it('maps status codes', () => {
    expect(named('4 Herrnegg')[0]?.status).toBe('closed');
    expect(named('310 Riepen')[0]?.status).toBe('closed');
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(45);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(29);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('merges slope segments listed under the same title, open when any segment is open', () => {
    expect(named('2B Trasse')).toHaveLength(1);
    expect(named('40B Sorega')).toEqual([expect.objectContaining({ source_id: '40B', status: 'open' })]);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ intermaps: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both/);
  });
});
