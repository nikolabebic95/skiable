import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('marecottes');
const raw = loadFixtures('marecottes');
const items = adapter.parse(raw, config);

describe('marecottes adapter', () => {
  it('reads the lifts and runs with the states the report shows', () => {
    const closed = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'closed').map((i) => i.source_id ?? i.source_name);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(4);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(9);
    expect(closed('lift')).toEqual([]);
    expect(closed('run')).toEqual(['2', '8']);
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('reads the French season and hours, but not the update time, which moves by itself', () => {
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '16:30', from: '2026-12-03', to: '2027-04-04' }]);
    expect(adapter).not.toHaveProperty('sourceChangedAt');
  });
});
