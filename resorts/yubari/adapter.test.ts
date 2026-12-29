import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('yubari');
const config = loadResortConfig('yubari');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
it('reads the lifts with their hours', () => {
  expect(parse().map((i) => [i.source_name, i.status])).toEqual([
    ['Beginners Lift 4', 'open'],
    ['Dancers Lift 4', 'open'],
    ['Shuttle Gondola 6', 'closed'],
    ['Swingers Lift 2', 'open'],
  ]);
  expect(find('Dancers Lift 4')?.hours).toEqual({ opens: '09:00', closes: '16:00' });
  expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T09:14:00');
});

it('knows no lift to run from an older list, and guesses no new words', () => {
  const old = parse(raw.official!, '2026-12-30');
  expect(find('Dancers Lift 4', old)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-29' });
  expect(find('Shuttle Gondola 6', old)?.status).toBe('closed');
  expect(find('Beginners Lift 4', parse(raw.official!.replace('運行中', '準備中')))?.status).toBe('unknown');
  expect(() => parse('<html></html>')).toThrow('yubari: lifts');
});
