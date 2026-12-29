import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

it('reads the lifts and courses of the three ski areas', () => {
  const items = adapter.parse(loadFixtures('yuzawasnowlink'), loadResortConfig('yuzawasnowlink'));
  const count = (sector: string, kind: string) => items.filter((i) => i.sector === sector && i.kind === kind).length;
  expect(['Gala Yuzawa', 'Ishiuchi Maruyama', 'Yuzawa Kogen'].map((s) => [count(s, 'lift'), count(s, 'run')])).toEqual([[11, 16], [14, 32], [6, 8]]);
  expect(items.find((i) => i.source_id === '12')).toMatchObject({ source_name: 'サンライズエクスプレス', sector: 'Ishiuchi Maruyama', status: 'closed', hours: { opens: '08:30' } });
});
