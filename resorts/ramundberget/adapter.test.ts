import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('ramundberget');
const items = adapter.parse(loadFixtures('ramundberget'), config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;
const lift = (name: string) => lifts.find((i) => i.source_name === name);
const run = (name: string) => runs.find((i) => i.source_name === name);

// The page of the evening of 2026-12-28.
describe('ramundberget adapter', () => {
  it('reads the lifts and slopes', () => {
    expect([lifts.length, open(lifts), runs.length, open(runs)]).toEqual([10, 10, 50, 27]);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
    expect(lift('Fjällgårdsbanan')?.status).toBe('open');
    expect(run('Slalombacken')?.status).toBe('open');
    expect(run('Kejsaren')?.status).toBe('closed');
  });

  it('gives a slope without a state as unknown', () => {
    const data = JSON.stringify('{"lifts":[{"name":"A","open":true}],"pistes":[{"name":"B"},{"name":"C","open":null}]}');
    const html = `<script>self.__next_f.push([1,${data}])</script>`;
    expect(adapter.parse({ official: html }, config).map((i) => i.status)).toEqual(['open', 'unknown', 'unknown']);
  });

  it('has no state for the two Stjärnliften when they differ', () => {
    const data = JSON.stringify('{"lifts":[{"name":"Stjärnliften 1","open":true},{"name":"Stjärnliften 2","open":false},{"name":"A","open":true}],"pistes":[{"name":"B","open":true}]}');
    const html = `<script>self.__next_f.push([1,${data}])</script>`;
    expect(adapter.parse({ official: html }, config).map((i) => i.status)).toEqual(['unknown', 'unknown', 'open', 'open']);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/ramundberget/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
