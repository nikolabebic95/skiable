import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('alta');
const raw = loadFixtures('alta');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (kind: string, name: string) => items.filter((i) => i.kind === kind && i.source_name === name);
const count = (list: typeof items, status: string) => list.filter((i) => i.status === status).length;

describe('alta adapter', () => {
  it('counts each run once, like the totals on the page', () => {
    expect(raw.official).toContain('"runs":{"open":110,"total":118}');
    expect([runs.length, count(runs, 'open'), count(runs, 'closed')]).toEqual([118, 110, 8]);
    expect([lifts.length, count(lifts, 'open')]).toEqual([5, 5]);
  });

  it('reads states and hours', () => {
    expect(find('lift', 'Supreme')).toMatchObject([{ status: 'open', hours: { opens: '09:15', closes: '15:30' } }]);
    expect(find('run', "Devil's Castle")).toMatchObject([{ status: 'closed' }]);
    expect(find('run', 'Westward Ho')).toMatchObject([{ status: 'open', sector: 'Wildcat' }]);
  });

  it('takes the newest edit as the time of the source', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T09:15:12');
  });

  it('fails when the page has no lifts', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow('no lifts');
  });
});
