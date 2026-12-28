import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('crestedbutte');
const raw = loadFixtures('crestedbutte');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('crestedbutte adapter', () => {
  it('reads every run and lift', () => {
    expect(runs).toHaveLength(168);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(78);
    expect(lifts).toHaveLength(15);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(13);
  });

  it('takes the hours from the lifts', () => {
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:58', closes: '16:00' }]);
  });
});
