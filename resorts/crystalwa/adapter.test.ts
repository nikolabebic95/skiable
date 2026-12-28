import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('crystalwa');
const raw = loadFixtures('crystalwa');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('crystalwa adapter', () => {
  it("agrees with the report's own totals: 59 of 85 trails, which miss one in High Campbell, and 10 of 11 lifts", () => {
    expect([count('run', 'open'), count('run')]).toEqual([59 + 1, 85 + 1]);
    expect([count('lift', 'open'), count('lift')]).toEqual([10, 11]);
  });

  it('keeps the runs where walking up is allowed', () => {
    expect(find('Quicksilver')).toMatchObject({ status: 'open' });
    expect(find('Discover Meadow')).toMatchObject({ status: 'open' });
  });

  it('calls a run closed while avalanche control is pending', () => {
    expect(find('Bear Pits')).toMatchObject({ status: 'closed', basis: 'closed until avalanche control is done' });
  });
});
