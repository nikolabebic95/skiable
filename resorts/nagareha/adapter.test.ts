import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('nagareha');
const raw = loadFixtures('nagareha');
const parse = (today: string, official = raw.official) => adapter.parse({ official }, config, undefined, today);
const items = parse('2026-12-28');
const find = (name: string, from = items) => from.find((i) => i.source_name === name);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('nagareha adapter', () => {
  it('reads the lifts and courses', () => {
    expect([count('lift', 'open'), count('lift')]).toEqual([1, 6]);
    expect([count('run', 'open'), count('run')]).toEqual([2, 6]);
    expect(find('第2ペアリフト')).toMatchObject({ kind: 'lift', status: 'open' });
    expect(find('山頂ゲレンデ')).toMatchObject({ kind: 'run', status: 'open', basis: 'partly open' });
    expect(find('第1ゲレンデ', parse('2026-12-28', raw.official.replace('〇', '☆')))).toMatchObject({ status: 'unknown', raw_status: '☆' });
  });

  it("doesn't take yesterday's running lifts for today's, by each list's own update time", () => {
    const next = parse('2026-12-29');
    expect(find('第2ペアリフト', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('山頂ゲレンデ', next)).toMatchObject({ status: 'open', basis: 'partly open, as of 2026-12-28' });
    const lifts = parse('2026-12-29', raw.official.replace('2026.12.28 05:48', '2026.12.29 05:48'));
    expect(find('第2ペアリフト', lifts)).toMatchObject({ status: 'open' });
    expect(find('第1ゲレンデ', lifts)).toMatchObject({ basis: 'as of 2026-12-28' });
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T05:48:00');
  });
});
