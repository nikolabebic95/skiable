import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const page = loadFixtures('2alpes').official;
const parse = (official: string) => adapter.parse({ official }, loadResortConfig('2alpes'));
const items = parse(page);
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('2alpes adapter', () => {
  it('reads the alpine runs and lifts, without the parks, the walks and the ice cave', () => {
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(81);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(40);
    expect(find('Grotte de glace')).toBeUndefined();
    expect(find('Easy Park')).toBeUndefined();
  });

  it('reads the states at night', () => {
    expect(items.some((i) => i.status !== 'closed')).toBe(false);
    expect(find('Côte Borel')).toMatchObject({ kind: 'run', raw_status: 'Fermé', sector: 'Jandri 3200-3600' });
    expect(find('TSD Fée')).toMatchObject({ kind: 'lift', raw_status: 'Fermée pour la nuit', basis: 'closed for the night' });
  });

  it.each([
    ['o', 'open'],
    ['p', 'closed'],
    ['m', 'closed'],
    ['x', 'unknown'],
  ])('reads the icon %s as %s', (icon, status) => {
    const changed = parse(page.replaceAll('statuts/f.png', `statuts/${icon}.png`));
    expect(find('Côte Borel', changed)?.status).toBe(status);
    expect(find('TSD Fée', changed)?.status).toBe('closed');
  });

  it('fails when no item has a state', () => {
    expect(() => parse(page.replace(/statuts\/\w+\.png/g, 'statuts/x.png'))).toThrow('no runs with a state');
    expect(() => parse('<html></html>')).toThrow('2alpes');
  });
});
