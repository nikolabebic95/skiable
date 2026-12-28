import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('feldis');
const raw = loadFixtures('feldis');
const items = adapter.parse(raw, config);

describe('feldis adapter', () => {
  it('reads the lifts and runs with the states the report shows', () => {
    const closed = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'closed').map((i) => i.source_id ?? i.source_name);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(4);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(7);
    expect(closed('lift')).toEqual(['C']);
    expect(closed('run')).toEqual(['2', '4', '5', '6', '7']);
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('reads the season, hours and update time', () => {
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:30', closes: '16:00', from: '2026-12-18', to: '2027-03-14' }]);
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T19:35:00');
  });
});
