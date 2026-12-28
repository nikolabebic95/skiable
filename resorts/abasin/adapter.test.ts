import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('abasin');
const raw = loadFixtures('abasin');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('abasin adapter', () => {
  it("agrees with the report's own totals: 15 of 147 trails, which miss two on the front and six in Montezuma Bowl, and 6 of 9 lifts", () => {
    expect([count('run', 'open'), count('run')]).toEqual([15, 147 + 2 + 6]);
    expect([count('lift', 'open'), count('lift')]).toEqual([6, 9]);
  });

  it('reads the hours of the lifts that run today', () => {
    expect(find('Black Mountain Express Lift')).toMatchObject({ status: 'open', basis: 'scheduled to open today' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '16:00', from: '2026-12-28', to: '2026-12-28' }]);
  });
});
