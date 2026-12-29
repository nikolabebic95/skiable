import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('seasidevalley');
const config = loadResortConfig('seasidevalley');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
it('reads the lifts with their hours', () => {
  expect(parse().map((i) => [i.source_name, i.status, i.hours])).toEqual([
    ['No. 1 Quad', 'open', { opens: '08:30', closes: '16:00' }],
    ['No. 2 Pair', 'open', undefined],
    ['No. 3 Pair', 'open', { opens: '09:00', closes: '16:00' }],
    ['No. 5 Pair', 'closed', undefined],
    ['No. 6 Pair', 'open', { opens: '09:10', closes: '15:30' }],
  ]);
  expect(find('No. 2 Pair')?.basis).toBe('opens once ready');
  expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T06:50:00'); // not the snow report's time
});

it("doesn't take the plan for another day for today's", () => {
  expect(find('No. 1 Quad', parse(raw.official!, '2026-12-28'))).toMatchObject({ status: 'unknown', basis: 'the list is for another day' });
  const madeTheDayBefore = raw.official!.replace(/2026年12月29日 06:50/, '2026年12月28日 15:00');
  expect(find('No. 1 Quad', parse(madeTheDayBefore))?.status).toBe('open');
});

it('reads a mark without a day, for which the list has to be from today', () => {
  const html = raw.official!.replace(/〇12月29日[^<]*/, '〇').replace(/〇12月29日[^<]*/, '△');
  expect(parse(html).slice(0, 2).map((i) => [i.status, i.basis])).toEqual([['open', undefined], ['closed', 'on hold']]);
  expect(find('No. 1 Quad', parse(html, '2026-12-30'))?.basis).toBe('not updated since 2026-12-29');
  expect(() => parse('<html></html>')).toThrow('seasidevalley: lifts');
});
