import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('beavercreek');
const raw = loadFixtures('beavercreek');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('beavercreek adapter', () => {
  it('reads every run and lift', () => {
    expect(runs).toHaveLength(182);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(91);
    expect(lifts).toHaveLength(25);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(21);
  });

  it("doesn't close the runs as late as the gondola from Avon", () => {
    expect(find('Riverfront Express Gondola')?.hours).toEqual({ opens: '08:30', closes: '17:00' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:30', closes: '16:00' }]);
  });
});
