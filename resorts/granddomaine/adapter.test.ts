import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('granddomaine'), loadResortConfig('granddomaine'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('granddomaine adapter', () => {
  it('reads the runs and lifts of both stations', () => {
    expect([count('run', 'open'), count('run')]).toEqual([32, 98]);
    expect([count('lift', 'open'), count('lift')]).toEqual([2, 46]);
    expect(new Set(items.map((i) => i.sector))).toEqual(new Set(['Saint François Longchamp', 'Valmorel']));
  });

  it('gives lifts their hours, except the village gondola', () => {
    expect(items.find((i) => i.source_name === 'TC PLANCHAMP')?.hours).toEqual({ opens: '09:00', closes: '16:45' });
    expect(items.find((i) => i.source_name === 'TELEBOURG')?.hours).toBeUndefined();
  });
});
