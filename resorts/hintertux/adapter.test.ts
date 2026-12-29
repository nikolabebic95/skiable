import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('hintertux');
const items = adapter.parse(loadFixtures('hintertux'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('hintertux adapter', () => {
  it('reads lifts, pistes and ski routes, and nothing else', () => {
    expect(lifts).toHaveLength(22);
    expect(runs).toHaveLength(32);
    expect(items.find((i) => /Halfpipe|Jump|Loipe|Winterwander|Sommerbergalm/.test(i.source_name))).toBeUndefined();
  });

  it('maps status codes and keeps piste numbers as ids', () => {
    expect(lifts.find((l) => l.source_name === 'Gletscherbus 3')).toMatchObject({ status: 'open' });
    expect(lifts.find((l) => l.source_name === '3er Schlegeis')).toMatchObject({ status: 'closed' });
    expect(lifts.find((l) => l.source_name === '10 EUB Gefrorene Wand')?.source_id).toBeUndefined();
    expect(runs.find((r) => r.source_name === '11a Kaserereck')).toMatchObject({ source_id: '11a', status: 'open' });
    expect(runs.find((r) => r.source_name === '1a Waldabfahrt')).toMatchObject({ source_id: '1a', status: 'closed' });
    expect(runs.find((r) => r.source_name === '14')).toMatchObject({ source_id: '14', status: 'closed' });
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(19);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(19);
    expect(runs.every((r) => r.source_id)).toBe(true);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('tells runs with the same number apart by feed id', () => {
    const named = (name: string) => runs.filter((r) => r.source_name === name).map((r) => r.source_id);
    expect(named('6 Schlegeis')).toEqual(['6 R_74863', '6 R_74868']);
    expect(named('9 Olperer innen')).toEqual(['9 R_74864']);
    expect(new Set(runs.map((r) => r.source_id)).size).toBe(runs.length);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ intermaps: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both/);
  });
});
