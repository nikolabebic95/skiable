import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('4vallees'), loadResortConfig('4vallees'));

describe('4vallees adapter', () => {
  it('reads the evening state, when nearly everything is being prepared for the next day, as closed', () => {
    expect(items.filter((i) => i.status === 'open').map((i) => i.source_name)).toEqual(['Le Châble-Verbier']);
  });

  it('tells apart lifts and pistes that share a name', () => {
    expect(items.filter((i) => i.source_name === 'Lacs').length).toBe(3);
    // The platter has no state on the map.
    expect(items.filter((i) => i.kind === 'lift' && i.source_name === 'Tournelle')).toMatchObject([
      { source_id: '207', status: 'closed' },
      { source_id: 'id-1980434', status: 'unknown' },
    ]);
  });
});
