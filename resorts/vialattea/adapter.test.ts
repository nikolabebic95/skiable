import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('vialattea'), loadResortConfig('vialattea'));
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

it('reads the four Italian sectors, without Montgenèvre', () => {
  expect([...new Set(items.map((i) => i.sector))]).toEqual(['Claviere', "Sauze d'Oulx", 'Sestriere', 'Sansicario']);
  expect([runs.length, runs.filter((r) => r.status === 'open').length]).toEqual([268, 179]);
  expect(lifts).toHaveLength(47);
  expect(lifts.filter((l) => l.status === 'closed').map((l) => l.source_name)).toEqual(['SG4. COLLETTO VERDE', 'SC TUASSIERES', 'SG3 COTE FAURE', 'SC LA MOTTA']);
});
