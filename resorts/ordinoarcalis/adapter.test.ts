import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('ordinoarcalis');
const raw = loadFixtures('ordinoarcalis');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('ordinoarcalis adapter', () => {
  it('agrees with the totals the page itself shows', () => {
    expect([count('run', 'open'), count('run')]).toEqual([24, 27]);
    expect([count('lift', 'open'), count('lift')]).toEqual([14, 16]);
    expect(count('run', 'unknown') + count('lift', 'unknown')).toBe(0);
  });

  it('gives every item its own name', () => {
    expect(new Set(items.map((i) => `${i.kind}:${i.source_name}`)).size).toBe(items.length);
  });

  it('reads the update time', () => {
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T13:34:00');
  });
});
