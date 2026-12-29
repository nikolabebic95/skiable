import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('akakura');
const raw = loadFixtures('akakura');

describe('akakura adapter', () => {
  it("reads Akakura Onsen's lifts and courses", () => {
    const items = adapter.parse(raw, config, undefined, '2026-12-28');
    const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
    expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([5, 9, 5, 12]);
    expect(items.find((i) => i.source_name === 'くまどー第1クワッド')).toMatchObject({ source_id: '6', status: 'open', hours: { opens: '08:30', closes: '17:00' } });
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T14:20:00');
  });

  it("doesn't take yesterday's lifts for today's", () => {
    const items = adapter.parse(raw, config, undefined, '2026-12-29');
    expect(items.find((i) => i.source_name === 'くまどー第1クワッド')).toMatchObject({ status: 'unknown' });
    expect(items.find((i) => i.source_name === 'パノラマコース')).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
  });
});
