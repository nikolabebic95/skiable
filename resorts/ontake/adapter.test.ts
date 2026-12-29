import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('ontake');

it('reads the lifts and the courses, including those of the Champion slope', () => {
  const items = adapter.parse(raw, loadResortConfig('ontake'), undefined, '2026-12-29');
  const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([3, 0, 12, 4]);
  expect(items.find((i) => i.source_name === 'エキスパートコース')).toMatchObject({ kind: 'run', source_id: '3', status: 'open' });
  expect(items.find((i) => i.source_name === 'チャンピオン沢コース')).toMatchObject({ source_id: '15', status: 'closed' });
  expect(adapter.sourceChangedAt!(raw, loadResortConfig('ontake'))).toBe('2026-12-29T06:45:00');
});
