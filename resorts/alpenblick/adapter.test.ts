import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

it('reads the lifts and courses, without the parks', () => {
  const items = adapter.parse(loadFixtures('alpenblick'), loadResortConfig('alpenblick'));
  const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([4, 1, 7, 9]);
  expect(items.find((i) => i.source_name === '池の平クワッド')).toMatchObject({ source_id: '3', status: 'open', hours: { opens: '08:30', closes: '16:00' } });
  expect(items.find((i) => i.source_name === 'レイクビューコース')).toMatchObject({ source_id: '5', status: 'closed' });
});
