import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('skagahogdi');
const config = loadResortConfig('skagahogdi');
const states = (today: string) => adapter.parse(raw, config, undefined, today).map((i) => i.status);

describe('skagahogdi adapter', () => {
  it('has no status on a weekday, which its hours call closed while lifts are open', () => {
    expect(new Set(states('2026-12-28'))).toEqual(new Set(['unknown']));
    expect(adapter.hours(raw, config, '2026-12-28')).toEqual([]);
  });

  it('has the state of each lift and run at the weekend', () => {
    expect(states('2027-01-02')).toHaveLength(17);
    expect(states('2027-01-02').filter((s) => s === 'open')).toHaveLength(7);
    expect(adapter.hours(raw, config, '2027-01-02')).toMatchObject([{ opens: '10:00', closes: '15:30' }]);
  });
});
