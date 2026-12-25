import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('snowbasin');
const raw = loadFixtures('snowbasin');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (name: string) => runs.filter((i) => i.source_name === name);

describe('snowbasin adapter', () => {
  it("agrees with the page's own totals", () => {
    // "96 / 115 Trails Open" counts neither the Porcupine area nor the access gates.
    const counted = runs.filter((r) => r.sector !== 'Porcupine');
    expect(counted).toHaveLength(115);
    expect(counted.filter((r) => r.status === 'open')).toHaveLength(96);
    expect(runs).toHaveLength(121);
    expect(lifts).toHaveLength(13);
    expect(lifts.every((l) => l.status === 'open')).toBe(true);
  });

  it('takes The Wallow from the runs, not from the access gates', () => {
    expect(run('The Wallow')).toMatchObject([{ sector: 'Needles', status: 'closed' }]);
    expect(run('Tram Gate')).toEqual([]);
  });

  it("doesn't take grooming for opening", () => {
    expect(run('Willow')).toMatchObject([{ status: 'closed', raw_status: 'Trail Closed' }]);
  });

  it('dates the report', () => {
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-25T05:12:00');
  });
});
