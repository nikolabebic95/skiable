import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('aletsch');
const raw = loadFixtures('aletsch');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');

describe('aletsch adapter', () => {
  it('reads the lifts of 25 Dec 2026', () => {
    expect(lifts).toHaveLength(35);
    expect(lifts.filter((l) => l.status === 'closed').map((l) => l.source_id)).toEqual(['U', 'X', 'Y', 'Z']);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(31);
  });

  it('reads the 118 listed runs (the summary says 121), nearly all closed for the night', () => {
    expect(runs).toHaveLength(118);
    expect(runs.filter((r) => r.status === 'open').map((r) => r.source_id)).toEqual(['12c', '12e', '18', '18 a']);
    expect(runs.filter((r) => r.status === 'closed')).toHaveLength(114);
  });

  it('gives lifts their hours, except the village funicular', () => {
    expect(lifts.find((l) => l.source_id === 'W')?.hours).toEqual({ opens: '09:15', closes: '16:30' });
    expect(lifts.find((l) => l.source_id === 'Q')?.hours).toBeUndefined();
  });

  it('tells runs with the same number apart', () => {
    const names = runs.map((r) => r.source_name);
    expect(names).toContain('50 Fährich (Rote Piste, 1,25 km)');
    expect(names).toContain('50 Fährich (Blaue Piste, 0,90 km)');
    expect(new Set(names).size).toBe(names.length);
    expect(runs.some((r) => r.source_id === '50')).toBe(false);
  });

  it('reads when the report was last updated', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^2026-12-25T\d{2}:\d{2}:00$/);
  });

  it('counts a lift in preparation as closed and an unfamiliar state as unknown', () => {
    const first = (state: string) => adapter.parse({ statusbericht: raw.statusbericht.replace('data-status="2"', `data-status="${state}"`) }, config);
    const changed = (state: string) => first(state).find((i, n) => i.raw_status !== items[n].raw_status)?.status;
    expect(changed('3')).toBe('closed');
    expect(changed('9')).toBe('unknown');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ statusbericht: '<html></html>' }, config)).toThrow(/unrecognised/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
