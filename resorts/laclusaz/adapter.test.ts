import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('laclusaz'), loadResortConfig('laclusaz'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('laclusaz adapter', () => {
  it('reads La Clusaz and Manigod from one bulletin', () => {
    expect([count('run', 'open'), count('run')]).toEqual([79, 90]);
    expect([count('lift', 'open'), count('lift')]).toEqual([37, 48]);
  });
});
