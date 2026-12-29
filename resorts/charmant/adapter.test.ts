import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('charmant');
const config = loadResortConfig('charmant');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
const count = (kind: string, status: string) => parse().filter((i) => i.kind === kind && i.status === status).length;

it('reads the courses, and the lifts from the bulletin when that is newer than the lift table', () => {
  const items = parse(undefined, '2026-12-28');
  expect(find('第1クワッドリフト', items)).toMatchObject({ status: 'open', hours: { opens: '08:30', closes: '16:00' } });
  expect(find('第3ペアリフト', items)?.status).toBe('unknown'); // hours in the bulletin, not running in the table
  expect(find('スノーマン', items)).toMatchObject({ status: 'open', basis: 'partly open' });
  expect(find('レーズン', items)).toMatchObject({ status: 'open', raw_status: '〇' });
  expect(find('プリンセス', items)?.status).toBe('closed');
  expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T14:53:30');
});

it('reads the lifts from the table once that is newer', () => {
  const lifts = parse(raw.official!.replace('2026-11-07 11:02:37', '2026-12-28 09:00:00'), '2026-12-28').filter((i) => i.kind === 'lift');
  expect(lifts.map((i) => [i.source_name, i.status])).toEqual([['第1クワッドリフト', 'closed'], ['第2ペアリフト', 'closed'], ['第3ペアリフト', 'closed']]);
});

it("doesn't take yesterday's bulletin as today's, or a stopped lift as running", () => {
  expect(find('第1クワッドリフト', parse(undefined, '2026-12-29'))?.status).toBe('unknown');
  const stopped = raw.official!.replace('8:30〜16:00', '強風のため運休');
  expect(find('第1クワッドリフト', parse(stopped, '2026-12-28'))?.status).toBe('closed');
  expect(() => parse('<html></html>')).toThrow('charmant: no lifts');
});