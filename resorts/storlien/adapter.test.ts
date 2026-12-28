import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('storlien'));
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');

// The page of the evening of 2026-12-28.
describe('storlien adapter', () => {
  it('reads the lifts by name, since two pairs share a number', () => {
    expect(lifts.map((i) => i.source_name)).toEqual([
      'Westliften',
      'Slalomliften lång',
      'Slalomliften kort',
      'Lill-lien',
      'Skurdalsliften lång',
      'Skurdalsliften kort',
      'Fjäll-lien',
      'Bånggårdsliften',
      'Smålien',
    ]);
    expect(lifts.every((i) => i.source_id === undefined)).toBe(true);
    expect(lifts.filter((i) => i.status === 'closed').map((i) => i.source_name)).toEqual(['Westliften']);
    expect(lifts.filter((i) => i.status === 'open')).toHaveLength(8);
  });

  it('reads the slopes by number', () => {
    expect(runs).toHaveLength(23);
    expect(runs.filter((i) => i.status === 'open').map((i) => i.source_id)).toEqual(['8', '10', '13', '15', '18', '19', '21', '22']);
    expect(runs.filter((i) => i.status === 'closed')).toHaveLength(15);
    expect(runs.find((i) => i.source_id === '17')).toMatchObject({ source_name: 'Ravinen', status: 'closed' });
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' })).toThrow(/storlien/);
    expect(() => adapter.parse({})).toThrow(/missing/);
  });
});
