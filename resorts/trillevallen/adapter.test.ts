import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('trillevallen'));
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').map((i) => i.source_name).sort();
const closed = (list: typeof items) => list.filter((i) => i.status === 'closed').map((i) => i.source_name).sort();

// The page of the evening of 2026-12-28.
describe('trillevallen adapter', () => {
  it('reads the lifts, and counts one that runs halfway as open', () => {
    expect([lifts.length, open(lifts).length]).toEqual([8, 6]);
    expect(closed(lifts)).toEqual(['Björnliften', 'Järvliften']);
    expect(lifts.find((i) => i.source_name === 'Illerliften')?.status).toBe('open');
  });

  it('reads the slopes', () => {
    expect([runs.length, closed(runs).length]).toEqual([21, 14]);
    expect(open(runs)).toEqual(['Björnbranten', 'Björnsvängen', 'Kaninbacken', 'Kvällssvängen', 'Lymmelbacken', 'Mullebacken', 'Stolsbranten']);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' })).toThrow(/trillevallen/);
    expect(() => adapter.parse({})).toThrow(/missing/);
  });
});
