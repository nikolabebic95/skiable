import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('sanmartino'), loadResortConfig('sanmartino'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('sanmartino adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([42, 15, 25, 9]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it("tells the two parts of run 22 apart, which share number and name, by Dolomiti Superski's id", () => {
    expect(items.filter((i) => i.source_name === 'Tognola 1').map(itemKey).sort()).toEqual(['run:22 Tognola 1 (216282)', 'run:22 Tognola 1 (216283)']);
    expect(find('run:31 Col Verde 1')).toBeDefined();
  });
});
