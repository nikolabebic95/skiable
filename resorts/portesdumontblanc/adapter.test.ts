import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('portesdumontblanc'), loadResortConfig('portesdumontblanc'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('portesdumontblanc adapter', () => {
  it('reads all four villages, including Cordon', () => {
    expect([count('run', 'open'), count('run')]).toEqual([39, 61]);
    expect([count('lift', 'open'), count('lift')]).toEqual([16, 22]);
  });
});
