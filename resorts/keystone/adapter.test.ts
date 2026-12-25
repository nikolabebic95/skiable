import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('keystone');
const raw = loadFixtures('keystone');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('keystone adapter', () => {
  it('agrees with the totals the page itself shows', () => {
    expect(runs).toHaveLength(144);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(59);
    expect(lifts).toHaveLength(21);
  });

  it("doesn't keep every run open for night skiing", () => {
    expect(find('River Run Gondola')?.hours).toEqual({ opens: '08:30', closes: '19:00' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:30', closes: '16:00' }]);
  });
});