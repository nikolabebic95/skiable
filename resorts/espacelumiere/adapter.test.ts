import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('espacelumiere'), loadResortConfig('espacelumiere'));
const count = (kind: string, basis?: string) => items.filter((i) => i.kind === kind && (!basis || i.basis === basis)).length;

describe('espacelumiere adapter', () => {
  it("has the bulletin's totals for La Foux, which count what is only planned", () => {
    expect([count('run', 'planned to open'), count('run')]).toEqual([32, 34]);
    expect([count('lift', 'planned to open'), count('lift')]).toEqual([15, 15]);
  });

  it('shows nothing that is only planned as open', () => {
    expect(items.filter((i) => i.status !== 'closed')).toEqual([]);
  });
});
