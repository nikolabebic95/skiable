import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('sapporokokusai');
const config = loadResortConfig('sapporokokusai');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
const count = (kind: string, status: string) => parse().filter((i) => i.kind === kind && i.status === status).length;

it('reads the lifts with their hours and the courses, without the parks', () => {
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([4, 1, 8, 0]);
  expect(find('Echo Quad')).toMatchObject({ kind: 'lift', status: 'open', hours: { opens: '09:10', closes: '15:20' } });
  expect(find('Woody Pair')?.status).toBe('closed');
  expect(find('Woody Trail')?.status).toBe('open');
});

it('reads partly open and closed courses, and guesses no new words', () => {
  const marks = ['△', '×', '準備中'];
  const items = parse(raw.official!.replace(/○/g, (s) => marks.shift() ?? s)).filter((i) => i.kind === 'run');
  expect(items.slice(0, 4).map((i) => [i.status, i.basis])).toEqual([['open', 'partly open'], ['closed', undefined], ['unknown', undefined], ['open', undefined]]);
  expect(find('Sky Cabin 8', parse(raw.official!.replace('運行時間 9:00', '運行見合わせ 9:00')))?.status).toBe('unknown');
  expect(() => parse('<html></html>')).toThrow('sapporokokusai: lifts');
});