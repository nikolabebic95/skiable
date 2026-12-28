import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('geilo'), loadResortConfig('geilo'), undefined, '2026-12-28');

describe('geilo adapter', () => {
  it('reads every lift and run', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(20);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(46);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });
});
