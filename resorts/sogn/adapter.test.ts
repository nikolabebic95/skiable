import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('sogn'), loadResortConfig('sogn'), undefined, '2026-12-28');

describe('sogn adapter', () => {
  it('reads every lift and run', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(4);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(10);
  });

  it('has no status while the season dates on Fnugg are out of date', () => {
    expect(items.every((i) => i.status === 'unknown')).toBe(true);
  });
});
