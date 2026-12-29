import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('al'), loadResortConfig('al'), undefined, '2026-12-28');

describe('al adapter', () => {
  it('reads every lift and run', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(7);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(19);
  });

  it('has no status while the season dates on Fnugg are out of date', () => {
    expect(items.every((i) => i.status === 'unknown')).toBe(true);
  });
});
