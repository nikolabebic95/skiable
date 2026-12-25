import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('lusia'), loadResortConfig('lusia'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('lusia adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([24, 20, 8, 8]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it('has both sides of the ski area, from two Dolomiti Superski regions', () => {
    expect(find('lift:202')).toMatchObject({ source_name: 'Valbona - Le Cune', sector: 'Alpe Lusia' });
    expect(find('lift:44')).toMatchObject({ source_name: 'Castelir - Fassane', sector: 'Bellamonte' });
  });

  it('keeps the run and the snowpark numbered 7 apart, without the dropped copy of the run', () => {
    expect(items.filter((i) => i.source_id?.startsWith('7')).map(itemKey).sort()).toEqual(['run:7 Direttissima', 'run:7 Morea Snowpark']);
  });
});
