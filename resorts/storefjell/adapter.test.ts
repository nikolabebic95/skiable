import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('storefjell'), loadResortConfig('storefjell'), undefined, '2026-12-28');

describe('storefjell adapter', () => {
  it('reads every lift and run', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(3);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(9);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });
});
