import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('hakodatenanae');
const parse = (html: string, today: string) => adapter.parse({ official: html }, loadResortConfig('hakodatenanae'), undefined, today);

it('reads the lifts and courses, without the restaurants', () => {
  const items = parse(raw.official!, '2026-12-28');
  const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([2, 1, 3, 5]);
  expect(items.find((i) => i.source_name === 'ゴンドラ')).toMatchObject({ status: 'open', hours: { opens: '09:00', closes: '15:00' } });
  expect(items.find((i) => i.source_name === '第1ペアリフト')).toMatchObject({ status: 'open', hours: { opens: '09:00', closes: '16:00' } });
  expect(items.find((i) => i.source_name === 'Shirakaba')).toMatchObject({ source_id: 'E', status: 'open' });
  expect(adapter.sourceChangedAt!(raw, loadResortConfig('hakodatenanae'))).toBe('2026-12-28T11:00:00');
});

it("doesn't take yesterday's lifts for today's", () => {
  const items = parse(raw.official!, '2026-12-29');
  expect(items.find((i) => i.source_name === 'ゴンドラ')?.status).toBe('unknown');
  expect(items.find((i) => i.source_name === 'Konuma')).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
});

it('adds the evening to the hours of a lift that runs then', () => {
  const html = raw.official!.replace(/(\(ナイター\)<\/td>\s*<td>[^<]*<\/td>\s*<td>)×/, '$1○');
  expect(parse(html, '2026-12-28').filter((i) => i.source_name.startsWith('第1ペア'))).toMatchObject([{ status: 'open', hours: { opens: '09:00', closes: '20:30' } }]);
});
