import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('eboshi');
const raw = loadFixtures('eboshi');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (official = raw.official, today = '2026-12-29') => adapter.parse({ official }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);

describe('eboshi adapter', () => {
  it('reads the lifts with their hours, and the courses without the parks', () => {
    const items = parse();
    expect([count(items, 'lift', 'closed'), count(items, 'lift')]).toEqual([6, 6]);
    expect([count(items, 'run', 'open'), count(items, 'run')]).toEqual([2, 12]);
    expect(find('ゴンドラ')).toMatchObject({ status: 'closed', basis: 'being prepared', hours: { opens: '08:30', closes: '16:00' } });
    expect([find('石子ゲレンデ')?.status, find('ダイナミックコース')?.status, find('ダイナミックコース1-2')?.status]).toEqual(['open', 'closed', 'closed']);
    expect(find('キッズパーク')).toBeUndefined();
  });

  it("doesn't guess at a new state", () => {
    expect(find('ゴンドラ', parse(raw.official.replace('準備中', '強風')))).toMatchObject({ status: 'unknown', raw_status: '強風' });
  });

  it("doesn't take yesterday's running lifts for today's", () => {
    const next = parse(raw.official.replace('準備中', '運行中'), '2026-12-30');
    expect(find('ゴンドラ', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-29' });
    expect(find('石子ゲレンデ', next)).toMatchObject({ status: 'open', basis: 'as of 2026-12-29' });
  });

  it('gives the time of the last change, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T07:30:00');
    expect(() => parse('<html></html>')).toThrow('eboshi: lifts');
  });
});
