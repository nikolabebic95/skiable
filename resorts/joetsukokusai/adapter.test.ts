import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('joetsukokusai');
const config = loadResortConfig('joetsukokusai');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
const count = (kind: string, status: string, from = parse()) => from.filter((i) => i.kind === kind && i.status === status).length;

it('reads the lifts and courses that are listed, and has the others closed', () => {
  expect([count('lift', 'open'), count('lift', 'closed'), count('lift', 'unknown')]).toEqual([8, 9, 0]);
  expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([5, 14, 3]);
  expect(find('Osawa No. 1 Triple')).toMatchObject({ status: 'closed', sector: 'Active Zone', basis: "not on today's list" });
  expect(find('Panorama Course 3 Ridge')?.status).toBe('open');
  expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T08:00:00');
});

it('reads until when each lift runs, and gives no night hours to those it says nothing about', () => {
  expect(find('Panorama No. 2')?.hours).toEqual({ opens: '08:30', closes: '16:00' });
  expect(find('Panorama No. 3')?.hours).toEqual({ opens: '08:30', closes: '15:00' });
  expect(find('Riesen No. 2')?.hours).toEqual({ opens: '08:00', closes: '20:40' });
  expect(find('Mina No. 1 Triple')?.hours).toBeUndefined();
});

it('reads from the notes which courses open later', () => {
  for (const name of ['Nagamine Course 1', 'Mina Course 1', 'Panorama Family Forest Course']) expect(find(name)).toMatchObject({ status: 'unknown', basis: 'opens once prepared' });
  expect(find('Riesen Family Forest Course')).toMatchObject({ status: 'open', basis: 'from 13:00' });
});

it('calls nothing closed when the lists may not be complete', () => {
  const fewer = parse(raw.official!.replace('<li>パノラマクワッドリフト</li>', ''));
  expect(find('Panorama Quad', fewer)?.status).toBe('unknown');
  expect(count('lift', 'closed', fewer)).toBe(0);
  expect(count('run', 'closed', fewer)).toBe(14);
  const renamed = parse(raw.official!.replace('<li>パノラマクワッドリフト</li>', '<li>新リフト</li>'));
  expect([find('新リフト', renamed)?.status, count('lift', 'closed', renamed)]).toEqual(['open', 0]);
});

it("knows nothing about today from the next day's list, which is there from 17:00", () => {
  const nextDay = [parse(raw.official!, '2026-12-28'), parse(raw.official!.replace('≪12月29日', '≪12月30日'))];
  for (const items of nextDay) expect(new Set(items.map((i) => i.status))).toEqual(new Set(['unknown']));
  expect(() => parse('<html></html>')).toThrow('joetsukokusai: no date');
});
