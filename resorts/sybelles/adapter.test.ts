import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('sybelles'), loadResortConfig('sybelles'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('sybelles adapter', () => {
  it('reads the runs and lifts of all the stations', () => {
    expect([count('run', 'open'), count('run')]).toEqual([97, 141]);
    expect([count('lift', 'open'), count('lift')]).toEqual([51, 65]);
  });

  it('reads from the message that a run is partly open or kept for races', () => {
    const named = (basis: string) => items.filter((i) => i.basis === basis).map((i) => i.source_name).sort();
    expect(named('partly open')).toEqual(['BALME', 'BLEUE', "CHALETS (Le Corbier - Saint-Jean-d'Arves)", 'ESCARGOT (La Toussuire - Les Bottières)', 'LES RAVIERES', 'PANORAMIQUE BAS', 'RACOURTS', 'TORTUE']);
    expect(named('closed for a race')).toEqual(['STADE DE SLALOM', 'STADE SLALOM']);
  });
});
