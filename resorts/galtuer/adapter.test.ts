import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('galtuer'), loadResortConfig('galtuer'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('galtuer adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([27, 23, 9, 9]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it('keeps a piste and a ski route with the same number apart', () => {
    expect(find('run:3 R_33361')?.status).toBe('open');
    expect(find('run:3 R_33377')?.status).toBe('closed');
    expect(find('run:3')).toBeUndefined();
  });

  it('keeps 12 and "12 a" apart', () => {
    expect(find('run:12')?.status).toBe('closed');
    expect(find('run:12a')?.status).toBe('open');
  });
});
