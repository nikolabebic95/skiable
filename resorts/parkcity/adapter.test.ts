import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('parkcity');
const raw = loadFixtures('parkcity');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('parkcity adapter', () => {
  it('reads every run and lift', () => {
    expect(runs).toHaveLength(349);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(204);
    expect(lifts).toHaveLength(42);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(4);
  });

  it("doesn't open the runs as early or close them as late as the village gondolas", () => {
    expect(find('Skyway Gondola')?.hours).toEqual({ opens: '07:00', closes: '18:00' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '16:00' }]);
  });

  it("doesn't call a scheduled lift without hours open", () => {
    expect(find('Bonanza Lift')).toMatchObject({ raw_status: 'Scheduled', status: 'unknown' });
  });
});
