import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('breckenridge');
const raw = loadFixtures('breckenridge');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('breckenridge adapter', () => {
  it('reads every run and lift', () => {
    expect(runs).toHaveLength(226);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(61);
    expect(lifts).toHaveLength(35);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(29);
  });

  it("doesn't open the runs as early or close them as late as the gondola from the town", () => {
    expect(find('BreckConnect Gondola')?.hours).toEqual({ opens: '08:00', closes: '17:00' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:25', closes: '16:00' }]);
  });
});
