import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('stowe');
const raw = loadFixtures('stowe');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('stowe adapter', () => {
  it('reads every run and lift', () => {
    expect(runs).toHaveLength(130);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(25);
    expect(lifts).toHaveLength(12);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(10);
  });

  it("doesn't open the runs as early as the gondola between the base areas", () => {
    expect(find('Over Easy Gondola')?.hours).toEqual({ opens: '07:30', closes: '17:00' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:00', closes: '16:30' }]);
  });

  it('counts a lift that opens at noon as open today', () => {
    expect(find('Sensation Quad')).toMatchObject({ raw_status: 'Scheduled', status: 'open', hours: { opens: '12:00' } });
  });
});
