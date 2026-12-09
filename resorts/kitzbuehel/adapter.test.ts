import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('kitzbuehel');
const items = adapter.parse(loadFixtures('kitzbuehel'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('kitzbuehel adapter', () => {
  it('reads lifts, pistes and ski routes, and nothing else', () => {
    expect(lifts).toHaveLength(59);
    expect(runs).toHaveLength(104);
    expect(items.find((i) => /Snowpark|Toboggan|Kitz-Cup|Kinder/.test(i.source_name))).toBeUndefined();
  });

  it('maps status codes and keeps numbers as ids', () => {
    expect(lifts.find((l) => l.source_id === 'A1')).toMatchObject({ source_name: 'A1 Hahnenkammbahn', status: 'open' });
    expect(lifts.find((l) => l.source_id === 'D9')).toMatchObject({ source_name: 'D9 3S-Bahn', status: 'closed' });
    expect(runs.find((r) => r.source_name === '26b Kaser-Krin')).toMatchObject({ source_id: '26b', status: 'closed' });
    expect(runs.filter((r) => r.source_id === '21').map((r) => r.source_name).sort()).toEqual([
      '21 Streif-Familienabfahrt',
      '21 Streif-Rennstrecke',
      '21 Walde',
    ]);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(36);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('reads per-lift operating hours', () => {
    expect(lifts.find((l) => l.source_id === 'A1')?.hours).toEqual({ opens: '08:30', closes: '16:00' });
    expect(lifts.find((l) => l.source_id === 'C1')?.hours).toEqual({ opens: '08:45', closes: '15:45' });
    expect(lifts.filter((l) => l.hours)).toHaveLength(32);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ facilities: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ facilities: '{"foo":1}' }, config)).toThrow(/facilities/);
    expect(() => adapter.parse({ facilities: '{"facilities":[]}' }, config)).toThrow(/expected both/);
  });
});
