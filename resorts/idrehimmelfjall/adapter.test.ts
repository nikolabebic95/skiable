import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('idrehimmelfjall');
const items = adapter.parse(loadFixtures('idrehimmelfjall'), config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;
const lift = (name: string) => lifts.find((i) => i.source_name === name);
const run = (name: string) => runs.find((i) => i.source_name === name);

// The page of the evening of 2026-12-28.
describe('idrehimmelfjall adapter', () => {
  it('reads the lifts and slopes', () => {
    expect([lifts.length, open(lifts), runs.length, open(runs)]).toEqual([12, 10, 31, 20]);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
    expect(lift('Sydexpressen')).toMatchObject({ source_id: 'N', status: 'open' });
    expect(lift('Torsliften')).toMatchObject({ source_id: 'I', status: 'closed' });
    expect(run('Långstigen')).toMatchObject({ source_id: '15', status: 'open' });
    expect(run('Långstigen övre')).toMatchObject({ source_id: '32', status: 'closed' });
  });

  it('reads a slope of two difficulties once, and gives a state it does not know as unknown', () => {
    const lift = '<li><p><span><span class="lift-tag">A</span> A</span><span class="status-tag">Vilar</span></p></li>';
    const run = '<li><p><span><span class="slope">2</span><span class="slope">2</span>B</span><span class="status-tag">Öppen</span></p></li>';
    expect(adapter.parse({ official: `<div class="stats-section"><ul>${lift}${run}</ul></div>` }, config)).toMatchObject([
      { kind: 'lift', source_name: 'A', status: 'unknown' },
      { kind: 'run', source_id: '2', source_name: 'B', status: 'open' },
    ]);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/idrehimmelfjall/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
