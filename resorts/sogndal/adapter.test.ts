import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('sogndal');
const config = loadResortConfig('sogndal');

describe('sogndal adapter', () => {
  it('has no status while the resort is marked as closed but lifts are open', () => {
    const items = adapter.parse(raw, config, undefined, '2026-12-28');
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(5);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(6);
    expect(items.every((i) => i.status === 'unknown')).toBe(true);
  });
});
