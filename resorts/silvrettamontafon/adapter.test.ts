import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('silvrettamontafon'), loadResortConfig('silvrettamontafon'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('silvrettamontafon adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([97, 65, 36, 35]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it('leaves out Kristberg, whose pistes 1-5 would pass for Hochjoch ones', () => {
    expect(items.filter((i) => /kristberg|silbis|lang ried|sattel/i.test(i.source_name))).toEqual([]);
  });

  it('keeps two stretches with the same number apart', () => {
    expect(find('run:20a R_17453')?.status).toBe('open');
    expect(find('run:20a R_17572')?.status).toBe('closed');
  });

  it('reads the cross track, which the feed has as a point of interest', () => {
    expect(find('run:Race Cross')).toMatchObject({ kind: 'run', status: 'closed' });
    expect(items.filter((i) => /cross/i.test(i.source_name))).toHaveLength(1);
  });
});
