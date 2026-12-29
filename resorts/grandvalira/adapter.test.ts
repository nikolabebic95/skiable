import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('grandvalira');
const raw = loadFixtures('grandvalira');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('grandvalira adapter', () => {
  it('agrees with the totals the page itself shows, plus nine snowparks and fun runs', () => {
    expect([count('run', 'open'), count('run')]).toEqual([91, 149]);
    expect([count('lift', 'open'), count('lift')]).toEqual([65, 73]);
    expect(count('run', 'unknown') + count('lift', 'unknown')).toBe(0);
  });

  it('gives every item its own name', () => {
    expect(new Set(items.map((i) => `${i.kind}:${i.source_name}`)).size).toBe(items.length);
  });

  it('reads the update time', () => {
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T15:27:00');
  });
});
