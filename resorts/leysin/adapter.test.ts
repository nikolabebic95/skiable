import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('leysin'), loadResortConfig('leysin'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];

describe('leysin adapter', () => {
  it('reads the lifts and runs', () => {
    expect(count('lift')).toEqual([18, 24]);
    expect(count('run')).toEqual([22, 32]);
  });

  it('tells the runs that share a name apart', () => {
    expect(items.filter((i) => i.source_name === 'Praz - Cornet').map((i) => [i.source_id, i.status])).toEqual([
      ['6752c637619784d06a146c67', 'closed'],
      ['6752c637619784d06a146c68', 'open'],
    ]);
  });
});
