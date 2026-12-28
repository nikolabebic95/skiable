import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('snoqualmie');
const raw = loadFixtures('snoqualmie');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

// Saved in the morning, before the first lift opened.
describe('snoqualmie adapter', () => {
  it("agrees with the report's own totals: 0 of 126 trails, without the 26 Nordic ones, and 0 of 25 lifts", () => {
    expect([count('run', 'closed'), count('run')]).toEqual([126 - 26, 126 - 26]);
    expect([count('lift', 'closed'), count('lift')]).toEqual([25, 25]);
  });

  it('gives the hours to Summit West, the only area that lists them', () => {
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '21:00', sector: 'Summit West' }]);
  });
});
