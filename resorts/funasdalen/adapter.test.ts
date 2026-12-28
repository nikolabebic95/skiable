import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('funasdalen');
const items = adapter.parse(loadFixtures('funasdalen'), config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;
const lift = (name: string) => lifts.find((i) => i.source_name === name);
const run = (name: string) => runs.find((i) => i.source_name === name);

// The page of the evening of 2026-12-28.
describe('funasdalen adapter', () => {
  it('reads the lifts and slopes', () => {
    expect([lifts.length, open(lifts), runs.length, open(runs)]).toEqual([5, 5, 18, 14]);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
    expect(lift('Funäsgondolen')?.status).toBe('open');
    expect(run('Gamla backen/Bybacken')?.status).toBe('open');
    expect(run('Nol i Egga')?.status).toBe('closed');
  });

  it('counts a slope hired by a group as closed, and a state it does not know as unknown', () => {
    const row = (kind: string, state: string) =>
      `<div class="${kind}-row"><strong>A</strong><p class="${kind}-status-value" data-status="${state}"></p></div>`;
    const html = row('lift', 'open') + row('slope', 'reserved') + row('slope', 'new');
    expect(adapter.parse({ official: html }, config).map((i) => i.status)).toEqual(['open', 'closed', 'unknown']);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/funasdalen/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
