import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

it('reads the lifts and courses of Madarao and Tangram', () => {
  const items = adapter.parse(loadFixtures('madarao'), loadResortConfig('madarao'));
  const count = (sector: string, kind: string, status: string) => items.filter((i) => i.sector === sector && i.kind === kind && i.status === status).length;
  expect([count('Madarao', 'lift', 'open'), count('Madarao', 'lift', 'closed'), count('Madarao', 'run', 'open'), count('Madarao', 'run', 'closed')]).toEqual([0, 10, 18, 18]);
  expect([count('Tangram', 'lift', 'open'), count('Tangram', 'lift', 'closed'), count('Tangram', 'run', 'open'), count('Tangram', 'run', 'closed')]).toEqual([0, 5, 0, 21]);
});
