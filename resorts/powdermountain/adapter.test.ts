import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('powdermountain');
const raw = loadFixtures('powdermountain');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (kind: string, name: string) => items.filter((i) => i.kind === kind && i.source_name === name);
const count = (list: typeof items, status: string) => list.filter((i) => i.status === status).length;

describe('powdermountain adapter', () => {
  it('counts the open lifts and runs', () => {
    expect([runs.length, count(runs, 'open'), count(runs, 'closed')]).toEqual([152, 79, 73]);
    expect([lifts.length, count(lifts, 'open'), count(lifts, 'closed')]).toEqual([8, 5, 3]);
  });

  it('reads states, areas and hours', () => {
    expect(find('lift', 'Hidden Lake Express')).toMatchObject([{ status: 'open', hours: { opens: '09:00', closes: '16:00' } }]);
    expect(find('lift', 'DMI')).toMatchObject([{ status: 'closed', raw_status: 'CLOSED', sector: 'DMI' }]);
    expect(find('run', 'Upper Sanctuary')).toMatchObject([{ status: 'open', sector: 'Cobabe Canyon' }]);
  });

  it('has expected items as closed until they open', () => {
    expect(find('lift', 'Lightning Ridge')).toMatchObject([{ status: 'closed', basis: 'planned to open' }]);
  });

  it('leaves out the gates that repeat an area or run', () => {
    expect(raw.official).toContain('GATE');
    expect(find('run', 'Cobabe Canyon')).toHaveLength(1);
    expect(find('run', 'James Peak')).toHaveLength(0);
  });

  it('takes the newest change as the time of the source', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T16:14:00.000Z');
  });

  it('fails when the page has no lists', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow('0 lifts and 0 runs');
  });
});
