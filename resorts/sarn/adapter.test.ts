import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('sarn');
const raw = loadFixtures('sarn');
const items = adapter.parse(raw, config);

describe('sarn adapter', () => {
  it('reads the lifts and runs with the states the report shows', () => {
    const closed = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'closed').map((i) => i.source_id ?? i.source_name);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(4);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(10);
    expect(closed('lift')).toEqual([]);
    expect(closed('run')).toEqual(['Stivetta', 'Rüs', 'Cuolumbass', 'Plattas', 'Waldpiste']);
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('reads the season, hours and update time', () => {
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '15:50', from: '2026-12-24', to: '2027-03-14' }]);
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T11:48:00');
  });
});
