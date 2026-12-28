import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('formigal'), loadResortConfig('formigal'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('formigal adapter', () => {
  it('agrees with the totals the page itself shows', () => {
    expect([count('run', 'open'), count('run')]).toEqual([106, 147]);
    // The page says 33 of 36: its lift summary has no line for rope tows, so it leaves out Peña Blanca, which was open.
    expect([count('lift', 'open'), count('lift')]).toEqual([34, 37]);
  });
});
