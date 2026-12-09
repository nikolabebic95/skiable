import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('turracherhoehe');
const items = adapter.parse(loadFixtures('turracherhoehe'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('turracherhoehe adapter', () => {
  it('reads lifts, pistes and ski routes, and nothing else', () => {
    expect(lifts).toHaveLength(16);
    expect(runs).toHaveLength(37);
    expect(items.find((i) => /Nachtskilauf|Nachtrodeln|new object|Funslope|Funpark|Nocky Flitzer/i.test(i.source_name))).toBeUndefined();
    expect(runs.find((r) => r.source_name === '34 Adrenalin - Skiroute')).toMatchObject({ source_id: '34', status: 'closed' });
  });

  it('maps status codes and matches the counts on turracherhoehe.at', () => {
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(10);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(21);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
    expect(lifts.find((l) => l.source_name === 'Kornockbahn')).toMatchObject({ status: 'open' });
    expect(lifts.find((l) => l.source_name === 'Panoramabahn')).toMatchObject({ status: 'closed' });
    expect(lifts.every((l) => l.source_id === undefined)).toBe(true);
  });

  it('keeps piste numbers as ids, except a number the feed uses twice', () => {
    expect(runs.find((r) => r.source_name === '14 Schafalmabfahrt')).toMatchObject({ source_id: '14', status: 'open' });
    expect(runs.find((r) => r.source_name === '21 Eisenhutabfahrt')).toMatchObject({ source_id: '21', status: 'closed' });
    expect(runs.find((r) => r.source_name === '6 Schafkopfabfahrt')?.source_id).toBeUndefined();
    expect(runs.find((r) => r.source_name === '6 Übungswiesenabfahrt links')?.source_id).toBeUndefined();
    expect(runs.find((r) => r.source_name === 'Verbindungspiste Engländer-Kornock')?.source_id).toBeUndefined();
    const ids = runs.flatMap((r) => (r.source_id ? [r.source_id] : []));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ intermaps: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both/);
  });
});
