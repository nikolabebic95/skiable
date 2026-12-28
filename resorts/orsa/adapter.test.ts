import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('orsa'));
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const names = (list: typeof items, status: string) => list.filter((i) => i.status === status).map((i) => i.source_name).sort();

// The page of the evening of 2026-12-28.
describe('orsa adapter', () => {
  it('reads the lifts', () => {
    expect([lifts.length, names(lifts, 'open').length]).toEqual([15, 11]);
    expect(names(lifts, 'closed')).toEqual(['Norr tvåan', 'Rovdjursliften', 'Råtjärnsliften', 'Östliften']);
  });

  it('reads the slopes', () => {
    expect([runs.length, names(runs, 'closed').length]).toEqual([25, 15]);
    expect(names(runs, 'open')).toEqual([
      'Bananen',
      'Barnbacken',
      'Fikabacken',
      'Mellanbacken',
      'Norrbacken',
      'Snowpark',
      'Söderbacken',
      'Till Norrbacken',
      'Till mellanbacken',
      'Äventyrsbacken',
    ]);
    expect(names(runs, 'closed')).toContain('Biffen - Offpist');
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' })).toThrow(/orsa/);
    expect(() => adapter.parse({})).toThrow(/missing/);
  });
});
