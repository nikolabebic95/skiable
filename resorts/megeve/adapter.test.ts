import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('megeve'), loadResortConfig('megeve'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

it('reads the runs and lifts of Megève, Saint-Gervais and Saint-Nicolas', () => {
  expect([count('run', 'open'), count('run')]).toEqual([74, 113]);
  expect([count('lift', 'open'), count('lift')]).toEqual([48, 57]);
  expect(new Set(items.map((i) => i.sector)).size).toBe(7);
});

it('tells the two runs called Schuss apart', () => {
  expect(items.filter((i) => i.source_name.startsWith('SCHUSS')).map((i) => i.source_name)).toEqual(["SCHUSS (Megève - MONT D'ARBOIS)", 'SCHUSS (Saint Gervais - SAINT-NICOLAS)']);
});

it('leaves the valley lifts, which run into the night, out of the resort hours', () => {
  expect(items.find((i) => i.source_name === 'ASCENSEUR DES THERMES')?.hours?.closes).toBe('23:30');
  expect(adapter.hours(loadFixtures('megeve'), loadResortConfig('megeve'))).toEqual([{ opens: '08:30', closes: '17:15' }]);
});
