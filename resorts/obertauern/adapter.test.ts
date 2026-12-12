import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('obertauern');
const items = adapter.parse(loadFixtures('obertauern'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const named = (name: string) => items.filter((i) => i.source_name === name);

describe('obertauern adapter', () => {
  it('reads every lift and slope, with the official number from the title as id', () => {
    expect(lifts).toHaveLength(26);
    expect(runs).toHaveLength(84);
    expect(items.every((i) => i.source_id)).toBe(true);
    expect(named('1 Zehnerkar')[0]).toMatchObject({ kind: 'lift', source_id: '1', status: 'open' });
    expect(named('14d Gamsleiten 1')[0]).toMatchObject({ kind: 'run', source_id: '14d', status: 'open' });
  });

  it('maps status codes', () => {
    expect(named('20 Gamskarlift')[0]?.status).toBe('closed');
    expect(named('1b Zehnerkar')[0]?.status).toBe('closed');
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(43);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(22);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('merges slope segments listed under the same title and drops the night-skiing entry', () => {
    expect(named('3e Plattenkar')).toEqual([expect.objectContaining({ source_id: '3e', status: 'closed' })]);
    expect(named('Nachtskibetrieb Donnerstag')).toHaveLength(0);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ intermaps: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both/);
  });
});
