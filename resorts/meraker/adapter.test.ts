import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('meraker'), loadResortConfig('meraker'), undefined, '2026-12-28');

describe('meraker adapter', () => {
  it('reads every lift and run', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(6);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(8);
    // The two children's lifts can't be told apart on the map, and one is open and the other closed.
    expect(items.filter((i) => i.status === 'unknown').map((i) => i.source_id)).toEqual(['5', '7']);
  });
});
