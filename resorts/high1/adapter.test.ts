import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('high1');
const raw = loadFixtures('high1');
const items = adapter.parse(raw, config);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

// The pages of 2026-12-29, 08:51 in Korea.
describe('high1 adapter', () => {
  it('reads the day states of the slopes, named by their group', () => {
    // Apollo VI is closed at night
    expect(names('run', 'open')).toEqual(['Zeus III', 'Zeus III-1', 'Apollo VI', 'Athena II', 'Athena III']);
    expect(names('run', 'closed')).toHaveLength(14);
    expect(names('run', 'closed')).toContain('Victoria I');
  });

  it('reads the day states of the lifts', () => {
    expect(names('lift', 'open')).toEqual(['Zeus', 'Apollo', 'Athena', 'Valley', 'Mountain', 'Palace']);
    expect(names('lift', 'closed')).toEqual(['Jupiter', 'Victoria', 'Hera']);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ ...raw, lifts: '<html><body>nope</body></html>' }, config)).toThrow(/high1: no lifts/);
    expect(() => adapter.parse({ runs: raw.runs }, config)).toThrow(/missing "lifts"/);
  });
});
