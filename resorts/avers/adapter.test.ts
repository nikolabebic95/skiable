import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('avers');
const raw = loadFixtures('avers');
const items = adapter.parse(raw, config);

describe('avers adapter', () => {
  it('reads the lifts and runs with the states the report shows', () => {
    const closed = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'closed').map((i) => i.source_id ?? i.source_name);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(3);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(9);
    expect(closed('lift')).toEqual(['Tscheischa']);
    expect(closed('run')).toEqual(['Tscheischa 1', 'Tscheischa 2', 'Tscheischa 3', 'Ponylift', 'Verbindung Tscheischa - Cawetta']);
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('reads the season, hours and update time', () => {
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:30', closes: '16:00', from: '2026-12-19', to: '2027-04-04' }]);
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T04:04:00');
  });
});
