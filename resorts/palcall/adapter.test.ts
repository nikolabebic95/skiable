import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('palcall');
const config = loadResortConfig('palcall');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const states = (items = parse()) => items.map((i) => [i.source_name, i.status]);

it('reads the lifts, without the one that is commented out', () => {
  expect(states()).toEqual([
    ['Tsumagoi Gondola', 'open'],
    ['No.1 high-speed lift', 'closed'],
    ['No.2 high-speed lift', 'open'],
    ['No.3 pair lift', 'closed'],
    ['Snow Escalator', 'open'],
  ]);
  expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T08:02:00');
});

it("reads the Japanese words that the page's script would translate", () => {
  const [gondola, first] = parse(raw.official!.replace('Operating', '減速運転').replace('Closed', '待機調査'));
  expect(gondola).toMatchObject({ status: 'open', basis: 'running slowly' });
  expect(first).toMatchObject({ status: 'closed', basis: 'on hold' });
});

it("doesn't take yesterday's states as today's", () => {
  expect(parse(undefined, '2026-12-30').map((i) => i.status)).toEqual(['unknown', 'closed', 'unknown', 'closed', 'unknown']);
});

it('refuses a page without states or an update time', () => {
  expect(() => parse(raw.official!.replace(/<td>.*?<\/td>/g, '<td></td>'))).toThrow('palcall: lifts');
  expect(() => parse(raw.official!.replace(/2026.*update/, ''))).toThrow('no update time');
});
