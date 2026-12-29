import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('iwappara');
const config = loadResortConfig('iwappara');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
const open = (kind: string) => parse().filter((i) => i.kind === kind && i.status === 'open').map((i) => i.source_name);

it('reads the lifts with their hours, and the courses', () => {
  expect(parse()).toHaveLength(7 + 20);
  expect(open('lift')).toEqual(['中央クワッドリフト', '第1ペアリフト', '第2ペアリフト', '第3ペアリフト']);
  expect(open('run')).toEqual(['メインバーン', 'グランドバーン', 'ワイドバーン', 'スマイルコース', 'ウエストコース', 'チャレンジコース']);
  expect(find('第2ペアリフト')?.hours).toEqual({ opens: '08:00', closes: '20:00' });
  expect(find('山頂クワッドリフト')?.status).toBe('closed');
  expect(find('アーチコース')).toMatchObject({ source_id: '20', status: 'closed' });
  expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29');
});

it("doesn't take another day's page as today's", () => {
  const nextMorning = parse(undefined, '2026-12-30');
  expect(find('第1ペアリフト', nextMorning)?.status).toBe('unknown');
  expect(find('メインバーン', nextMorning)).toMatchObject({ status: 'open', basis: 'as of 2026-12-29' });
  // Published on the 29th, rewritten that evening for the 30th.
  const evening = parse(raw.official!.replace('12月29日の営業', '12月30日の営業'));
  expect(evening.every((i) => i.status === 'unknown' && !i.hours)).toBe(true);
});

it('reads a lift stopped during the day as closed, whatever its hours', () => {
  expect(find('中央クワッドリフト', parse(raw.official!.replace('8:30～16:30', '8:30～16:30 強風のため運休')))?.status).toBe('closed');
});

it('refuses a page without states or a date', () => {
  expect(() => parse('<html></html>')).toThrow('iwappara: lifts');
  expect(() => parse(raw.official!.replace(/<td>[○×]<\/td>/g, '<td></td>'))).toThrow('iwappara: courses');
  expect(() => parse(raw.official!.replace(/<h1.*h1>/, '').replace(/<time.*time>/, ''))).toThrow('no date');
});
