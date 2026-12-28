import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('spluegen');
const raw = loadFixtures('spluegen');
const items = adapter.parse(raw, config);

describe('spluegen adapter', () => {
  it('reads the lifts and runs with the states the report shows', () => {
    const closed = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'closed').map((i) => i.source_id ?? i.source_name);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(7);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(16);
    expect(closed('lift')).toEqual([]);
    expect(closed('run')).toEqual(['3', '5', '5a', '10', '14']);
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('drops the number repeated in the names', () => {
    expect(items.find((i) => i.kind === 'run' && i.source_id === '1')?.source_name).toBe('Talpiste');
  });

  it('reads the season, hours and update time', () => {
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:30', closes: '16:00', from: '2026-12-05', to: '2027-03-29' }]);
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T18:59:00');
  });
});
