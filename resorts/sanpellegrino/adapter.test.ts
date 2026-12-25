import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('sanpellegrino'), loadResortConfig('sanpellegrino'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('sanpellegrino adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([43, 30, 17, 11]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it("doesn't include Alpe Lusia's runs and lifts", () => {
    expect([...new Set(items.map((i) => i.sector))]).toEqual(['San Pellegrino / Falcade', undefined]);
    expect(items.filter((i) => !i.sector).map((i) => i.source_name).sort()).toEqual([
      'Connection Alpe Lusia-San Pellegrino', 'Free Ski Shuttle Alpe Lusia-San Pellegrino',
    ]);
  });
});
