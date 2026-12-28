import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('boscogurin'), loadResortConfig('boscogurin'));

describe('boscogurin adapter', () => {
  it('tells the two Stafla runs apart', () => {
    const stafla = items.filter((i) => i.kind === 'run' && i.source_name === 'Stafla');
    expect(stafla.map((i) => i.source_id).sort()).toEqual(['R_611652', 'R_611653']);
  });
});
