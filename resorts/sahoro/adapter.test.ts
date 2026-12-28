import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

it('reads the lifts, closed for the night, and the courses', () => {
  const items = adapter.parse(loadFixtures('sahoro'), loadResortConfig('sahoro'));
  const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([0, 10, 13, 8]);
  expect(items.find((i) => i.source_name === 'サホロゴンドラ')).toMatchObject({ status: 'closed', basis: 'closed for the day', hours: { opens: '09:00', closes: '15:30' } });
});
