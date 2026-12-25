import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('plose'), loadResortConfig('plose'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('plose adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([23, 17, 12, 12]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it('has the Plose and the small lifts of its valley, without Gitschberg Jochtal', () => {
    expect([...new Set(items.map((i) => i.sector))].sort()).toEqual(['Feldthurns', 'Lüsen', 'Plose', 'Terenten', 'Villnöß']);
    expect(find('run:2 Plose Schoenboden')).toBeDefined();
  });
});
