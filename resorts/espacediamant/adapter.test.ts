import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('espacediamant'), loadResortConfig('espacediamant'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('espacediamant adapter', () => {
  it('reads the runs and lifts of all five stations', () => {
    expect([count('run', 'open'), count('run')]).toEqual([147, 196]);
    expect([count('lift', 'open'), count('lift')]).toEqual([59, 76]);
  });
});
