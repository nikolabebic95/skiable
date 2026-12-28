import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('skeikampen'), loadResortConfig('skeikampen'), undefined, '2026-12-28');

describe('skeikampen adapter', () => {
  it('reads every lift and run', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(11);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(21);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });
});
