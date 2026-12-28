import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('montgenevre'), loadResortConfig('montgenevre'));

it('reads the French sector', () => {
  const runs = items.filter((i) => i.kind === 'run');
  expect(runs).toHaveLength(49);
  expect(runs.filter((r) => r.status === 'closed').map((r) => r.source_name)).toEqual(['Baisses', 'Pharo rouge', 'Doire', 'Tremplin', 'Tetras', 'Reserve', 'Chaberton']);
  expect(items.filter((i) => i.kind === 'lift').map((l) => l.status)).toEqual(Array(22).fill('open'));
});
