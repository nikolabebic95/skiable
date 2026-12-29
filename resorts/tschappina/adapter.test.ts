import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('tschappina');
const raw = loadFixtures('tschappina');
const items = adapter.parse(raw, config);

describe('tschappina adapter', () => {
  it('reads the lifts and runs with the states the report shows', () => {
    const closed = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'closed').map((i) => i.source_id ?? i.source_name);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(4);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(11);
    expect(closed('lift')).toEqual([]);
    expect(closed('run')).toEqual(['1', '2', '6', '7', '9', '11']);
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('gives the two lifts lettered C no letter, as it would not tell them apart', () => {
    expect(items.filter((i) => i.kind === 'lift' && !i.source_id).map((i) => i.source_name)).toEqual(['Lüsch 2', 'Oberurmein']);
  });

  it('reads the season, hours and update time', () => {
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '16:00', from: '2026-12-23', to: '2027-03-29' }]);
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T08:06:00');
  });
});
