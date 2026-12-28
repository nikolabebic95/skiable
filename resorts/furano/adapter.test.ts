import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('furano'), loadResortConfig('furano'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

it("reads furano's courses and lifts", () => {
  expect([count('run'), count('lift')]).toEqual([[22, 28], [9, 11]]);
  expect(find('run', 'K2')).toMatchObject({ status: 'closed', sector: '北の峰ZONE' });
  expect(find('lift', 'A')).toMatchObject({ source_name: '富良野 ロープウェー', status: 'open', hours: { opens: '08:30', closes: '15:20' } });
});
