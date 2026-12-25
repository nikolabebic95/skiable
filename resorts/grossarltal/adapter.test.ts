import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('grossarltal');
const raw = loadFixtures('grossarltal');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('grossarltal adapter', () => {
  it('reads the lifts and runs of both sides, without the snowpark and funslope', () => {
    expect([open(lifts), lifts.length]).toEqual([13, 17]);
    expect([open(runs), runs.length]).toEqual([23, 37]);
    expect(items.some((i) => /Funslope|Snowpark|WISBI/.test(i.source_name))).toBe(false);
  });

  it('keeps apart the two Kreuzkogel lifts and the two runs numbered D7a', () => {
    expect(lifts.filter((l) => l.source_name === 'Kreuzkogel').map((l) => l.source_id)).toEqual(['chairlift2 Kreuzkogel', 'chairlift6 Kreuzkogel']);
    expect(runs.filter((r) => /^D7[ab]$/.test(r.source_id ?? '')).map((r) => [r.source_id, r.source_name]).sort()).toEqual([
      ['D7a', 'Familienabfahrt Kristall'],
      ['D7b', 'Familienabfahrt Brandlalm'],
    ]);
  });

  it('reads states, hours and the time of the last change', () => {
    expect(runs.find((r) => r.source_id === '3b')?.status).toBe('open');
    expect(runs.find((r) => r.source_id === '4a')?.status).toBe('closed');
    expect(lifts.find((l) => l.source_name === 'Kieserlbahn I')).toMatchObject({ status: 'open', hours: { opens: '08:30', closes: '16:00' } });
    expect(adapter.sourceChangedAt?.(raw, config)).toBe('2026-12-25T16:45:00');
  });

  it('throws on a page without the lists', () => {
    expect(() => adapter.parse({ status: '<html></html>' }, config)).toThrow(/grossarltal/);
  });
});
