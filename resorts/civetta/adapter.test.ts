import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('civetta'), loadResortConfig('civetta'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('civetta adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([47, 31, 27, 18]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it('covers all four sectors and keeps repeated numbers apart', () => {
    expect([...new Set(items.map((i) => i.sector))].sort()).toEqual(['Alleghe', 'Palafavera', 'Selva di Cadore', 'Zoldo']);
    expect(find('run:39 Cristelin 1')).toBeDefined();
    expect(find('run:47 Raccordo Casot')?.source_name).toBe('Raccordo Casot');
  });
});
