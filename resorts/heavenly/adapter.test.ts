import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('heavenly');
const raw = loadFixtures('heavenly');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('heavenly adapter', () => {
  it('reads every run and lift', () => {
    expect(runs).toHaveLength(113);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(95);
    expect(lifts).toHaveLength(27);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(1);
  });

  it("leaves the runs' hours to resort.yaml, as only two late-opening lifts have any", () => {
    expect(find('Mott')?.hours).toEqual({ opens: '10:00', closes: '15:00' });
    expect(adapter.hours(raw, config)).toEqual([]);
    expect(config.hours?.periods).toEqual([expect.objectContaining({ opens: '09:00', closes: '16:00' })]);
  });
});
