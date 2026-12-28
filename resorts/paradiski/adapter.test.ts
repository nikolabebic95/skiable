import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('paradiski'), loadResortConfig('paradiski'));
const count = (kind: string, sector: string) => {
  const all = items.filter((i) => i.kind === kind && i.sector === sector);
  return [all.filter((i) => i.status === 'open').length, all.length];
};

describe('paradiski adapter', () => {
  it('reads the runs and lifts of both areas', () => {
    expect(count('run', 'La Plagne')).toEqual([15, 139]); // as la-plagne.com counted them at the time
    expect(count('run', 'Les Arcs')).toEqual([3, 115]);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(129);
    expect(items.filter((i) => i.kind === 'lift' && i.status === 'open')).toHaveLength(27);
  });

  it('tells the runs that both areas have apart', () => {
    expect(items.filter((i) => i.source_name.startsWith('AROLLES')).map((i) => i.source_name).sort()).toEqual(['AROLLES (La Plagne)', 'AROLLES (Les Arcs)']);
  });
});
