import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('maiko');
const config = loadResortConfig('maiko');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const open = (kind: string, from = parse()) => from.filter((i) => i.kind === kind && i.status === 'open').map((i) => i.source_name);
const closed = (kind: string) => parse().filter((i) => i.kind === kind && i.status === 'closed').length;

it('reads the lifts by their place in the table and the courses by colour', () => {
  expect(open('lift')).toEqual(['Maiko Gondola', 'Okusoechi Quad', 'Okusoechi Pair', 'Maiko Center Quad']);
  expect(parse()[0]?.hours).toEqual({ opens: '08:00', closes: '15:00' });
  expect(open('run')).toEqual(['パラダイスコース', 'キンダーコース', '奥添地ランランコース', 'GuiGui Course', 'ルンルンコース', 'SuiSui Course', 'ラクラクコース', 'SanSan Course']);
  expect([closed('lift'), closed('run')]).toEqual([6, 22]);
  expect(parse().find((i) => i.source_name === 'オフピステゾーン')?.status).toBe('closed');
});

it('guesses no new colours, and refuses a table with a lift more or less', () => {
  const blue = parse(raw.official!.replaceAll('#ff0000', '#0000ff')).filter((i) => i.kind === 'run');
  expect(blue.filter((i) => i.status === 'unknown')).toHaveLength(8);
  expect(() => parse(raw.official!.replace('<li>運休</li>', ''))).toThrow('maiko: 9 lifts');
});

it("doesn't use another day's states", () => {
  expect(open('lift', parse(raw.official, '2026-12-30'))).toEqual([]);
});
