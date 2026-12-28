import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('sugarloaf'), loadResortConfig('sugarloaf'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('sugarloaf adapter', () => {
  it("agrees with the report's own totals: 28 of 176 trails and 6 of 15 lifts", () => {
    expect([count('run', 'open'), count('run')]).toEqual([28, 176]);
    expect([count('lift', 'open'), count('lift')]).toEqual([6, 15]);
  });

  it('leaves closed runs that are partly open unknown', () => {
    expect(items.filter((i) => i.status === 'unknown').map((i) => i.source_name).sort()).toEqual(['Good Chance X-Cut', 'Upper Binder']);
  });
});
