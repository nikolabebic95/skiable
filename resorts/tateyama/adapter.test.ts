import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('tateyama');
const config = loadResortConfig('tateyama');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
it('reads the lifts of both areas, without the kids park and night skiing', () => {
  expect(parse().map((i) => [i.source_name, i.status])).toEqual([
    ['Raicho Valley No. 2 Pair A', 'closed'],
    ['Gokurakuzaka No. 1 Quad', 'open'],
    ['Raicho Valley No. 2 Pair B', 'open'],
    ['Gokurakuzaka Vista Quad', 'open'],
    ['Raicho Valley No. 3 Pair', 'open'],
    ['Gokurakuzaka No. 3 Pair', 'open'],
    ['Raicho Valley No. 5 Pair', 'open'],
  ]);
  expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T07:32:00');
});

it('reads the other states of the legend, and guesses no new words', () => {
  const words = ['運行予定', '見合せ中', '整備中'];
  const items = parse(raw.official!.replace(/運行中/g, (s) => words.shift() ?? s));
  expect(items.slice(1, 5).map((i) => [i.status, i.basis])).toEqual([['closed', 'being prepared to open'], ['closed', 'on hold'], ['unknown', undefined], ['open', undefined]]);
});

it('knows no lift to run from an older list', () => {
  expect(new Set(parse(raw.official!, '2026-12-30').map((i) => i.status))).toEqual(new Set(['closed', 'unknown']));
  expect(() => parse('<html></html>')).toThrow('tateyama: lifts');
});
