import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('massif');
const raw = loadFixtures('massif');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('massif adapter', () => {
  it('reads every lift, and the trails of every sector', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([3, 5]); // the home page says 3 of 8
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([15, 47]);
    expect(find('Massif Express (Télécabine)')).toEqual({ kind: 'lift', source_name: 'Massif Express (Télécabine)', status: 'open', raw_status: 'Ouvert' });
    expect(find('La Combe (Haut)')).toMatchObject({ kind: 'run', status: 'open', sector: 'Grande-Pointe' });
    expect(find('La Combe (Bas)')).toMatchObject({ kind: 'run', status: 'closed', sector: 'Grande-Pointe' });
  });

  it('leaves a state it does not know unknown', () => {
    const changed = adapter.parse({ official: raw.official.replaceAll('>Ouvert<', '>En attente<') }, config);
    expect(find('Camp-Boule Express', changed)).toMatchObject({ status: 'unknown', raw_status: 'En attente' });
  });

  it('refuses a page without the lists', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('massif: no runs on the page');
  });
});
