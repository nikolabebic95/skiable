import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('gerlitzen');
const items = adapter.parse(loadFixtures('gerlitzen'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('gerlitzen adapter', () => {
  it('reads lifts, pistes and ski routes, and nothing else', () => {
    expect(lifts).toHaveLength(21);
    expect(runs).toHaveLength(39);
    expect(items.find((i) => /Klösterle-Innerteuchen|Winterwanderweg|Skitourengeher|Kammerhütte/.test(i.source_name))).toBeUndefined();
  });

  it('maps status codes and keeps piste numbers and lift letters as ids', () => {
    expect(lifts.find((l) => l.source_name === 'A Kanzelbahn I')).toMatchObject({ source_id: 'A', status: 'open' });
    expect(lifts.find((l) => l.source_name === 'Pöllingerbahn')).toMatchObject({ source_id: 'F', status: 'closed' });
    expect(lifts.find((l) => l.source_name === 'Schneebärenland Klösterle')?.source_id).toBeUndefined();
    expect(runs.find((r) => r.source_name === '5a Moserabfahrt')).toMatchObject({ source_id: '5a', status: 'open' });
    expect(runs.find((r) => r.source_name === '2 Panoramaabfahrt')).toMatchObject({ source_id: '2', status: 'closed' });
    expect(runs.find((r) => r.source_name === '30 Rock`n`Roll')).toMatchObject({ source_id: '30', status: 'closed' });
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(20);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(18);
    expect(runs.every((r) => r.source_id)).toBe(true);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ intermaps: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both/);
  });
});
