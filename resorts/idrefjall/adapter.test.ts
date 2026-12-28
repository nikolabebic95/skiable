import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('idrefjall');
const items = adapter.parse(loadFixtures('idrefjall'), config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;
const lift = (name: string) => lifts.find((i) => i.source_name === name);
const run = (name: string) => runs.find((i) => i.source_name === name);

// The page of the evening of 2026-12-28.
describe('idrefjall adapter', () => {
  it('reads the lifts and slopes', () => {
    expect([lifts.length, open(lifts), runs.length, open(runs)]).toEqual([24, 18, 41, 22]);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
    expect(lift('Ost 4:an')?.status).toBe('closed');
    expect(run('Västbacken')).toMatchObject({ source_id: '1', status: 'open' });
    expect(run('Chocken')).toMatchObject({ source_id: '24', status: 'closed' });
  });

  it('reads the hours of a lift, and leaves its letter out of the name', () => {
    expect(lift('Nord 6:an')).toMatchObject({ status: 'open', hours: { closes: '18:00' } });
    expect(lift('Familjeliften')).toBeDefined(); // "K- Familjeliften" on the page
    expect(lift('Nordtransporten')?.source_id).toBeUndefined();
    expect(lift('Chockentransporten')?.hours).toBeUndefined();
  });

  it('gives a state it does not know as unknown', () => {
    const row = (kind: string, cls: string) => `<tr class="${kind}"><td>1 - A</td><td class="${cls}"></td></tr>`;
    const html = `<table>${row('skiLift-info', 'slope-open')}${row('slope-info', 'slope-new')}</table>`;
    expect(adapter.parse({ official: html }, config).map((i) => i.status)).toEqual(['open', 'unknown']);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/idrefjall/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
