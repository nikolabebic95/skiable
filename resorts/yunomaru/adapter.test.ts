import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('yunomaru');
const config = loadResortConfig('yunomaru');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const open = (kind: string, from = parse()) => from.filter((i) => i.kind === kind && i.status === 'open').map((i) => i.source_name);
const closed = (kind: string) => parse().filter((i) => i.kind === kind && i.status === 'closed').length;

it('reads the lifts and courses', () => {
  expect(open('lift')).toEqual(['第2ペアリフト', '第3ペアリフト', '第5トリプルリフト']);
  expect(open('run')).toEqual(['No. 2 Slope', 'No. 3 Slope', '無料そりコーナー']);
  expect([closed('lift'), closed('run')]).toEqual([3, 9]);
  expect(adapter.sourceChangedAt?.(raw, config)).toBe('2026-12-29T09:06:00');
});

it("guesses no new words and doesn't use another day's states", () => {
  const items = parse(raw.official!.replaceAll('運行中', '準備中'));
  expect(items.find((i) => i.source_name === '第2ペアリフト')?.status).toBe('unknown');
  expect(open('lift', parse(raw.official, '2026-12-30'))).toEqual([]);
});
