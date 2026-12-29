import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('schwarzsee');
const raw = loadFixtures('schwarzsee');
const items = adapter.parse(raw, config);

describe('schwarzsee adapter', () => {
  it('reads the lifts and runs with the states the report shows', () => {
    const closed = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'closed').map((i) => i.source_id ?? i.source_name);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(6);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(10);
    expect(closed('lift')).toEqual(['A', 'B', 'D', 'E', 'F']);
    expect(closed('run')).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('reads the season and hours, but not the update time, which moves by itself', () => {
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:30', closes: '16:30', from: '2026-12-19', to: '2027-03-14' }]);
    expect(adapter).not.toHaveProperty('sourceChangedAt');
  });
});
