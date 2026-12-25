import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('gitschberg'), loadResortConfig('gitschberg'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('gitschberg adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([29, 8, 14, 7]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it('covers only Gitschberg Jochtal', () => {
    expect(new Set(items.map((i) => i.sector))).toEqual(new Set(['Gitschberg Jochtal']));
    expect(find('run:10 Skimovie')).toBeDefined();
  });
});
