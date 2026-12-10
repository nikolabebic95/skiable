import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('skiwelt');
const raw = loadFixtures('skiwelt');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const named = (name: string) => items.filter((i) => i.source_name === name);

describe('skiwelt adapter', () => {
  it('reads SkiWelt lifts and slopes, with the official number from the title as id', () => {
    expect(lifts).toHaveLength(88);
    expect(runs).toHaveLength(150);
    expect(named('20 Salvenbahn I (8EUB)')[0]).toMatchObject({ kind: 'lift', source_id: '20', status: 'open' });
    expect(named('16a Götschen - Abfahrt')[0]).toMatchObject({ kind: 'run', source_id: '16a', status: 'closed' });
    expect(named('100 b Astbergbahn Talabfahrt')[0]?.source_id).toBe('100b');
    expect(named('4EUB Brandstadl')[0]?.source_id).toBeUndefined();
  });

  it('drops the KitzSki items the feed lists without status, but keeps Westendorf, which both feeds list', () => {
    expect(items.some((i) => /^[A-H]\d/.test(i.source_name))).toBe(false);
    expect(named('21 Streif-Rennstrecke')).toHaveLength(0);
    expect(named('114 Talkaserbahn')[0]).toMatchObject({ kind: 'lift', status: 'open' });
    expect(adapter.parse({ ...raw, kitzski: '{"lifts":[],"slopes":[]}' }, config).filter((i) => i.kind === 'run').length).toBeGreaterThan(runs.length);
  });

  it('maps status codes', () => {
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(58);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(43);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ kitzski: raw.kitzski }, config)).toThrow(/missing "intermaps"/);
    expect(() => adapter.parse({ intermaps: raw.intermaps }, config)).toThrow(/missing "kitzski"/);
    expect(() => adapter.parse({ ...raw, intermaps: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ ...raw, intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ ...raw, intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both/);
  });
});
