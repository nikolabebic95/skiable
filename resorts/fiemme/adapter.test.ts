import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('fiemme'), loadResortConfig('fiemme'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('fiemme adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([70, 55, 33, 31]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it('covers every sector but Bellamonte, which is in lusia', () => {
    expect([...new Set(items.map((i) => i.sector))].sort()).toEqual([
      'Alpe Cermis', 'Deutschnofen / Petersberg', 'Jochgrimm', 'Obereggen', 'Pampeago', 'Passo Lavazè', 'Predazzo',
    ]);
  });
});
