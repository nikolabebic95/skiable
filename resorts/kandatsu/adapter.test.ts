import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

it('reads the lifts and courses, with plain numbers for circled ones', () => {
  const items = adapter.parse(loadFixtures('kandatsu'), loadResortConfig('kandatsu'));
  expect([items.filter((i) => i.kind === 'lift').length, items.filter((i) => i.kind === 'run').length]).toEqual([5, 21]);
  expect(items.find((i) => i.source_id === '1786')).toMatchObject({ source_name: 'プロキオン1', status: 'closed', hours: { opens: '08:00', closes: '16:30' } });
});
