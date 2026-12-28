import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('klappen');
const raw = loadFixtures('klappen');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;
const lift = (name: string) => lifts.find((i) => i.source_name === name);
const run = (name: string) => runs.find((i) => i.source_name === name);

// The page of the evening of 2026-12-28.
describe('klappen adapter', () => {
  it('reads slopes, off-piste, ski roads and lifts', () => {
    const count = (sector: string) => runs.filter((i) => i.sector === sector);
    expect([lifts.length, open(lifts)]).toEqual([22, 18]);
    expect(['Pister', 'Offpist', 'Skidvägar'].map((s) => [count(s).length, open(count(s))])).toEqual([[41, 23], [2, 0], [16, 2]]);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items, and gives lifts no number', () => {
    expect(lifts.filter((i) => i.status === 'closed').map((i) => i.source_name).sort()).toEqual(['Orren', 'Rödhaken', 'Ugglan', 'Örnen']);
    expect(lifts.every((i) => i.source_id === undefined)).toBe(true);
    expect(run('Skidskolebacken')).toMatchObject({ source_id: '1', status: 'open' });
    expect(run('Trollriket nord')).toMatchObject({ source_id: '5', status: 'closed' });
  });

  it('reads when the page was updated', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T07:16:00');
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/klappen/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
