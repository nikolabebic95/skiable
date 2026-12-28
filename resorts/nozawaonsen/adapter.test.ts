import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('nozawaonsen');
const raw = loadFixtures('nozawaonsen');
const parse = (official: string, today = '2026-12-28') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (kind: string, id: string, from = items) => from.find((i) => i.kind === kind && i.source_id === id);

describe('nozawaonsen adapter', () => {
  it('reads the lifts and runs', () => {
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift')]).toEqual([1, 14, 15]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([10, 35, 45]);
    expect(find('lift', '15')).toMatchObject({ source_name: '遊ロード', status: 'open' });
    expect(find('run', '10')).toMatchObject({ source_name: 'パラダイスゲレンデ', status: 'open' });
    expect(find('run', '16')).toMatchObject({ source_name: 'シュナイダーコース', status: 'closed' });
    expect(items.at(-1)).toMatchObject({ source_name: 'ハーフパイプ', status: 'closed' });
  });

  it("reads △ as partly open, and doesn't guess at a new symbol", () => {
    expect(find('run', '1', parse(raw.official.replace('〇', '△')))).toMatchObject({ status: 'open', basis: 'partly open' });
    expect(find('run', '1', parse(raw.official.replace('〇', '◯')))).toMatchObject({ status: 'open' });
    expect(find('run', '1', parse(raw.official.replace('〇', '☆')))).toMatchObject({ status: 'unknown', raw_status: '☆' });
  });

  it("doesn't take yesterday's running lifts for today's", () => {
    const next = parse(raw.official.replace('〇', '△'), '2026-12-29');
    expect(find('lift', '15', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('run', '1', next)).toMatchObject({ status: 'open', basis: 'partly open, as of 2026-12-28' });
    expect(find('run', '16', next)).not.toHaveProperty('basis');
  });

  it('gives the later of its two update times', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^\d{4}-12-28T16:02:00$/);
    expect(() => parse('<html></html>')).toThrow('nozawaonsen: lifts');
  });
});
