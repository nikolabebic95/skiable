import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('kijimadaira');
const config = loadResortConfig('kijimadaira');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const open = (kind: string, from = parse()) => from.filter((i) => i.kind === kind && i.status === 'open').map((i) => i.source_name);
const closed = (kind: string) => parse().filter((i) => i.kind === kind && i.status === 'closed').length;

it('reads the lifts and courses without the legend', () => {
  expect(open('lift')).toEqual(['スカイリフト', 'エーアイリフト', 'ロマンスリフト']);
  expect(open('run')).toEqual(expect.arrayContaining(['スカイコース', 'パーフェクトコース', 'ロマンスコース', 'キッズパーク', 'エーアイコース']));
  expect([closed('lift'), open('run').length, closed('run')]).toEqual([3, 5, 8]);
  expect(adapter.sourceChangedAt?.(raw, config)).toBe('2026-12-29T07:33:00');
});

it('reads the triangle as a waiting lift but a partly open course', () => {
  const items = parse(raw.official!.replaceAll('<span class="cirle">', '<span class="tago">'));
  expect(items.find((i) => i.source_name === 'スカイリフト')?.status).toBe('closed');
  expect(items.find((i) => i.source_name === 'スカイコース')).toMatchObject({ status: 'open', basis: 'restricted or partly open' });
});

it("doesn't use another day's states", () => {
  expect(open('lift', parse(raw.official, '2026-12-30'))).toEqual([]);
});
