import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('shizukuishi'), loadResortConfig('shizukuishi'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

it("reads shizukuishi's courses and lifts", () => {
  expect([count('run'), count('lift')]).toEqual([[7, 20], [3, 6]]);
  expect(find('run', 'D3')).toMatchObject({ source_name: 'ジョイフルコース', status: 'open' });
  expect(find('lift', 'E')).toMatchObject({ source_name: '雫石高速リフト', status: 'closed' });
});
