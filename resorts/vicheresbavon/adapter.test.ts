import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import champex from '../champex/adapter.ts';
import lafouly from '../lafouly/adapter.ts';
import { mapItems, sourceItems } from '../_shared/infosnow.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('vicheresbavon'), loadResortConfig('vicheresbavon'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const status = (kind: string, name: string) => items.filter((i) => i.kind === kind && i.source_name === name).map((i) => i.status);

describe('vicheresbavon adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([5, 5]);
    expect(count('run')).toEqual([11, 14]);
    expect(status('run', '8 Le Botza')).toEqual(['closed']);
    expect(status('run', "5 L'Arête")).toEqual(['open']);
    expect(status('lift', 'La Lorette (Bourg-St-Pierre)')).toEqual(['open']);
  });

  it('shares the map with Champex and La Fouly, with nothing left out or shown twice', () => {
    const { infosnow } = loadFixtures('vicheresbavon');
    const ids = [adapter, champex, lafouly].flatMap((a) => a.parse({ infosnow }, loadResortConfig('vicheresbavon'))).map((i) => i.source_id);
    const all = sourceItems(mapItems(infosnow), { key: 'id' }).map((i) => i.source_id);
    expect(ids.sort()).toEqual(all.sort());
  });
});
