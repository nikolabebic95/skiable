import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('tazawako');
const config = loadResortConfig('tazawako');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
const count = (kind: string, status: string) => parse().filter((i) => i.kind === kind && i.status === status).length;

it('reads the lifts and the courses', () => {
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([1, 5, 2, 16]);
  expect(find('かもしかクワッドリフト')).toMatchObject({ status: 'open', hours: { opens: '09:30', closes: '16:00' } });
  expect(find('駒ケ岳第2コース')?.status).toBe('open');
  expect(find('スノーパーク')).toMatchObject({ status: 'closed', raw_status: '※準備中' });
  expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T06:31:00');
});

it("doesn't take yesterday's running lift as running", () => {
  const items = parse(undefined, '2026-12-30');
  expect(find('かもしかクワッドリフト', items)?.status).toBe('unknown');
  expect(find('かもしかコース', items)).toMatchObject({ status: 'open', basis: 'as of 2026-12-29' });
});

it("doesn't guess what new words mean", () => {
  expect(find('かもしかコース', parse(raw.official!.replace('本日圧雪', '調整中')))?.status).toBe('unknown');
  expect(() => parse('<html></html>')).toThrow('tazawako: lifts');
});