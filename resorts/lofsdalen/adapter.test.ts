import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('lofsdalen');
const raw = loadFixtures('lofsdalen');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;
const lift = (name: string) => lifts.find((i) => i.source_name === name);
const run = (name: string) => runs.find((i) => i.source_name === name);

// The page of the evening of 2026-12-28.
describe('lofsdalen adapter', () => {
  it('reads the tables visitors see', () => {
    expect([lifts.length, open(lifts), runs.length, open(runs)]).toEqual([9, 5, 25, 13]);
    expect(lift('Lången Express')).toMatchObject({ status: 'open', hours: { opens: '09:00', closes: '16:00' } });
    expect(run('Skicross')).toMatchObject({ source_id: '6', status: 'open' });
    expect(run('Rännan')).toMatchObject({ source_id: '18', status: 'closed' });
  });

  it.each([
    ['Öppet', 'open'],
    ['Öppen, tunt snötäcke', 'open'],
    ['', 'closed'],
    ['Stängd', 'closed'],
    ['Arbete pågår', 'closed'],
    ['Öppnar snart', 'unknown'],
    ['Delvis öppen', 'unknown'],
  ])('reads "%s" as %s', (text, status) => {
    const official = `<table><tr><td>Lift</td><td>09:00-16:00</td><td>x</td></tr><tr><td>4. Snutten</td><td>${text}</td></tr></table>`;
    expect(adapter.parse({ official }, config).find((i) => i.kind === 'run')?.status).toBe(status);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/lofsdalen/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
