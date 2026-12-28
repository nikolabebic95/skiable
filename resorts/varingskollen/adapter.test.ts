import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('varingskollen'), loadResortConfig('varingskollen'), undefined, '2026-12-28');

describe('varingskollen adapter', () => {
  it('reads every lift and run', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(5);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(6);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });
});
