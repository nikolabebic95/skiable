import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('myokosuginohara'), loadResortConfig('myokosuginohara'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

it("reads myokosuginohara's courses and lifts", () => {
  expect([count('run'), count('lift')]).toEqual([[0, 16], [1, 5]]);
  expect(find('lift', 'A')).toMatchObject({ source_name: '杉ノ原ゴンドラ', status: 'open' });
  expect(find('lift', 'B')).not.toHaveProperty('hours');
});
