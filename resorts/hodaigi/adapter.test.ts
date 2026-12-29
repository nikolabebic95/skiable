import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('hodaigi');
const config = loadResortConfig('hodaigi');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
const open = (kind: string) => parse().filter((i) => i.kind === kind && i.status === 'open').map((i) => i.source_name);

it('reads the lifts and the courses, each once', () => {
  expect(parse()).toHaveLength(7 + 22);
  expect(open('lift')).toEqual(['第2ペアリフト', '第6ペアリフト', 'スノーエスカレーター']);
  expect(open('run')).toEqual(['第2西コース', 'ファミリーゲレンデ']);
  expect(find('第8クワッドリフト')).toMatchObject({ status: 'closed', basis: 'being prepared' });
  expect(find('第9クワッドリフト')?.basis).toBeUndefined();
  expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T08:45:00');
});

it('says when only a part of a course in several shapes is open', () => {
  const html = raw.official!.replace(/is-ready(" data-name="たんぽぽ)/, 'is-active$1');
  expect(find('たんぽぽコース', parse(html))).toMatchObject({ status: 'open', basis: 'partly open' });
});

it("doesn't take yesterday's states as today's", () => {
  expect(find('第2ペアリフト', parse(undefined, '2026-12-30'))?.status).toBe('unknown');
  expect(find('ファミリーゲレンデ', parse(undefined, '2026-12-30'))).toMatchObject({ status: 'open', basis: 'as of 2026-12-29' });
});

it('refuses a page without states or an update time', () => {
  expect(() => parse(raw.official!.replace(/is-(active|ready|close)/g, 'x'))).toThrow('hodaigi: lifts');
  expect(() => parse(raw.official!.replace('更新', '').replace('08:45', ''))).toThrow('no update time');
});
