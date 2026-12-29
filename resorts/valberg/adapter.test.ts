import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('valberg'), loadResortConfig('valberg'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('valberg adapter', () => {
  it('counts the same open runs and lifts as the site of the resort', () => {
    expect([count('run', 'open'), count('run')]).toEqual([18, 56]);
    expect([count('lift', 'open'), count('lift')]).toEqual([9, 21]);
  });
});
