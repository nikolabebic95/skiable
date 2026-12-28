import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('hakkaisan'), loadResortConfig('hakkaisan'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

it("reads hakkaisan's courses and lifts", () => {
  expect([count('run'), count('lift')]).toEqual([[0, 11], [0, 4]]);
  expect(find('lift', 'A')).toMatchObject({ source_name: '八海山ロープウェー', status: 'closed', hours: { last_ascent: '15:00' } });
});
