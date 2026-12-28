import { describe, expect, it, vi } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('jaun');
const raw = loadFixtures('jaun');
const items = adapter.parse(raw, config);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

describe('jaun adapter', () => {
  it('reads the lifts, without the gondola\'s row for walkers', () => {
    expect(names('lift', 'open')).toEqual(['Schattenhalb', 'Oberbach – Kinderlift']);
    expect(names('lift', 'closed')).toEqual(['Gastlosenexpress – Ski', 'Pinocchio – Kleinskilift', 'Fussmatta']);
  });

  it('reads the runs, without their number and length', () => {
    expect(names('run', 'open')).toEqual(['Oberbach', 'Schattenhalb/FIS']);
    expect(names('run', 'closed')).toHaveLength(16);
    expect(names('run', 'closed').slice(0, 2)).toEqual(['Pilarda', 'Schortritzen']);
  });

  it('reads the hours and the time of the states', () => {
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '09:00', closes: '16:15' }]);
    vi.useFakeTimers({ now: new Date('2026-12-28T20:00:00Z') });
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T04:04:00');
    vi.useRealTimers();
  });

  it('fails when the page has no states', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow('no lifts');
    expect(() => adapter.parse({}, config)).toThrow('missing');
  });
});
