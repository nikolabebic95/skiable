import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('northstar');
const raw = loadFixtures('northstar');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('northstar adapter', () => {
  it('reads every run and lift', () => {
    expect(runs).toHaveLength(105);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(90);
    expect(lifts).toHaveLength(19);
    // 14 in the feed; three are mid-mountain carpets, which have no state here
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(11);
  });

  it('has no state for the four mid-mountain carpets when they differ', () => {
    const names = ['Hemlock Carpet', 'Jeffrey Pines Carpet', 'Juniper Carpet', 'Sugar Pine Carpet'];
    expect(names.map((n) => find(n)?.status)).toEqual(names.map(() => 'unknown'));
  });

  it("doesn't keep the runs open as long as the Highlands Gondola", () => {
    expect(find('Highlands Gondola')?.hours).toEqual({ opens: '07:45', closes: '20:00' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:30', closes: '16:30' }]);
  });
});
