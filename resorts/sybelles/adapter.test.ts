import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('sybelles'), loadResortConfig('sybelles'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('sybelles adapter', () => {
  it('reads the runs and lifts of all the stations', () => {
    expect([count('run', 'open'), count('run')]).toEqual([99, 141]);
    expect([count('lift', 'open'), count('lift')]).toEqual([51, 65]);
  });
});
