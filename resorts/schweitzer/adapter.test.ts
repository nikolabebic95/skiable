import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('schweitzer');
const raw = loadFixtures('schweitzer');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('schweitzer adapter', () => {
  it('has every downhill trail and lift the resort lists, without the cross-country trails', () => {
    // The report's own total (78 of 92 trails) is lower than its list, which has halves of runs, runouts and parks.
    expect([count('run', 'open'), count('run')]).toEqual([98, 115]);
    expect([count('lift', 'open'), count('lift')]).toEqual([7, 10]);
    expect(items.some((i) => i.sector === 'Cross Country Trails')).toBe(false);
  });
});
