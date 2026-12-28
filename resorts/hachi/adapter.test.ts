import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('hachi');
const raw = loadFixtures('hachi');
const parse = (official: string, today = '2026-12-28') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (id: string, from = items) => from.find((i) => i.source_id === id);

describe('hachi adapter', () => {
  it('reads both areas, telling lifts from runs and same-named ones apart', () => {
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift')]).toEqual([11, 0, 22]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([9, 4, 35]);
    expect(find('hachi/ファミリーゲレンデ')).toMatchObject({ kind: 'run', status: 'open', raw_status: '△', basis: expect.stringMatching(/^partly open; from 16:00/), sector: 'Hachi Kogen' });
    expect(find('hachikita/ファミリーゲレンデ')).toMatchObject({ status: 'open', raw_status: '○', sector: 'Hachikita' });
    expect(find('hachi/大久保第1リフト')).toMatchObject({ kind: 'lift' });
  });

  it('leaves "-" and a new state unknown', () => {
    expect(find('hachi/中央クワッドリフト')).toMatchObject({ status: 'unknown', raw_status: '-' });
    const next = parse(raw.official.replaceAll(/(couse_condition\d+": )"3"/g, '$1"4"'));
    expect(find('hachikita/中央クワッドリフト', next)).toMatchObject({ status: 'unknown', raw_status: '4' });
  });

  it("doesn't take the lifts of another day for today's, by each area's own date", () => {
    const feed = JSON.parse(raw.official);
    feed.Conditions['2'].Condition.today = '2026-12-29';
    const next = parse(JSON.stringify(feed), '2026-12-29');
    expect(find('hachi/中央ペアリフト', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('hachikita/中央クワッドリフト', next)).toMatchObject({ status: 'open' });
    expect(adapter.sourceChangedAt!({ official: JSON.stringify(feed) }, config)).toBe('2026-12-28T00:00:00');
  });

  it('refuses a feed that lacks an area', () => {
    expect(() => parse('{"Conditions":{}}')).toThrow('hachi: no list');
  });
});
