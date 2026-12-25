import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('dreizinnen'), loadResortConfig('dreizinnen'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('dreizinnen adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([84, 77, 30, 29]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it('keeps the two halves of run 11 apart', () => {
    expect(find('run:11 M. Elmo - Stiergarten')?.sector).toBe('Helm / Stiergarten / Rotwand');
    expect(find('run:11 Stiergarten - Sesto')).toBeDefined();
  });
});
