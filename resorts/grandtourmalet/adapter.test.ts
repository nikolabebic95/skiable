import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
const cfg = loadResortConfig('grandtourmalet');
const raw = loadFixtures('grandtourmalet');
const items = adapter.parse(raw, cfg);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

it('reads the ski runs and lifts, and nothing else', () => {
  expect([runs.length, runs.filter((r) => r.status === 'open').length]).toEqual([51, 38]);
  expect(lifts).toHaveLength(27);
  expect(lifts.filter((l) => l.status === 'closed').map((l) => l.source_name)).toEqual(['TK Etoile 1 - 2', 'TS 4 Termes', 'TK Carrières']);
  expect([...new Set(items.map((i) => i.sector))]).toEqual(['Barèges', 'Mongie']);
  expect(runs.find((r) => r.source_name === 'Toue')).toEqual({ kind: 'run', source_name: 'Toue', status: 'open', raw_status: 'OPEN', sector: 'Barèges' });
});

it('never shows a run that is not open yet, or an unknown state, as open', () => {
  const withState = (s: string) => adapter.parse({ official: raw.official.replaceAll('OPEN', s) }, cfg)[0];
  expect(withState('DELAYED')).toMatchObject({ status: 'closed', basis: 'opening delayed' });
  expect(withState('IN_PREVISION')).toMatchObject({ status: 'closed', basis: 'planned to open' });
  expect(withState('OUT_OF_PERIOD').status).toBe('closed');
  expect(withState('AUTRE').status).toBe('unknown');
});

it('throws when a list is missing', () => {
  expect(() => adapter.parse({ official: '<p>maintenance</p>' }, cfg)).toThrow('no ALPINESKITRAILS');
  expect(() => adapter.parse({ official: raw.official.replace('LIFTS', 'AUTRE') }, cfg)).toThrow('no LIFTS');
});
