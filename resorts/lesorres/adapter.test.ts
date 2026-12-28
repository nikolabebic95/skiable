import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
const cfg = loadResortConfig('lesorres');
const raw = loadFixtures('lesorres');
const items = adapter.parse(raw, cfg);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const names = (list: typeof items, status: string) => list.filter((i) => i.status === status).map((i) => i.source_name);

it('reads the lifts and runs of the five sectors', () => {
  expect([...new Set(items.map((i) => i.sector))]).toHaveLength(5);
  expect(lifts).toHaveLength(16);
  expect(names(lifts, 'closed')).toEqual(['Pramouton', 'Portette']);
  expect(lifts.find((l) => l.source_name === 'Portette')?.basis).toBe('planned to open');
  expect(runs).toHaveLength(37);
  expect(names(runs, 'closed')).toEqual(['Orivette', 'Clos de Guis', 'Pralonguet', 'Ecureuil', 'Blanchon', 'Horrible', 'Grand Cabane', 'Pousterle']);
  expect(lifts[1]).toEqual({
    kind: 'lift', source_name: 'Prévieux', status: 'open', raw_status: 'ouvert-ouvert', sector: 'SECTEUR PRELONGIS', hours: { opens: '09:05', closes: '16:30' },
  });
});

it('gives a run that is only partly open no state', () => {
  expect(runs.filter((r) => r.status === 'unknown').map((r) => [r.source_name, r.basis])).toEqual([
    ['Bergerie', 'only partly open'],
    ['Cembros', 'only the lower part is open'],
    ['Gentianes', 'only the lower part is open'],
    ['Portette', 'only the lower part is open'],
    ['Vallon des Fontaines', 'only the lower part is open'],
  ]);
  const withNote = (s: string) => adapter.parse({ official: raw.official.replace('les 2 premiers Murs', s) }, cfg).find((i) => i.source_name === 'Bergerie');
  expect(withNote('bas fermé')).toMatchObject({ status: 'unknown', basis: 'only the upper part is open' });
  expect(withNote('neige fraîche')).toMatchObject({ status: 'open' });
});

it('never shows an unknown state as open', () => {
  expect(adapter.parse({ official: raw.official.replaceAll('ouvert-ouvert', 'ouvert-autre') }, cfg)[0].status).toBe('unknown');
});

it('reads when the page was last updated', () => {
  expect(adapter.sourceChangedAt?.(raw, cfg)).toBe('2026-12-28T10:31:00');
  expect(adapter.sourceChangedAt?.({ official: raw.official.replace('28 décembre', '3 février') }, cfg)).toBe('2026-02-03T10:31:00');
  expect(adapter.sourceChangedAt?.({ official: raw.official.replace('10h31', '') }, cfg)).toBeUndefined();
});

it('throws when the lists are missing', () => {
  expect(() => adapter.parse({ official: '<p>maintenance</p>' }, cfg)).toThrow('no runs');
});
