import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('lesrousses');
const raw = loadFixtures('lesrousses');
const items = adapter.parse(raw, config);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

describe('lesrousses adapter', () => {
  it('reads the downhill lifts and runs, all shut in the evening', () => {
    expect(names('lift', 'closed')).toHaveLength(18);
    expect(names('run', 'closed')).toHaveLength(31);
    expect(items).toHaveLength(49);
  });

  it('keeps the two lifts called Serra and the two runs called Auvernes apart', () => {
    expect(items.filter((i) => /^(Serra|Auvernes) \(Les/.test(i.source_name)).map((i) => [i.source_name.split(', ')[1], i.raw_status])).toEqual([
      ['chairlift)', 'FORECAST'], ['surface lift)', 'CLOSED'], ['blue)', 'FORECAST'], ['black)', 'CLOSED'],
    ]);
  });
});
