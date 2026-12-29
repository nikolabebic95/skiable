import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const raw = loadFixtures('tarnaby');
const items = adapter.parse(raw);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const run = (id: string) => runs.find((i) => i.source_id === id);

// The page of the evening of 2026-12-28.
describe('tarnaby adapter', () => {
  it('reads the lifts, with hours for the open ones', () => {
    expect(lifts.map((i) => [i.source_id, i.source_name, i.status, i.hours !== undefined])).toEqual([
      ['4', 'Ingemarliften', 'open', true],
      ['3', 'Lasseliften', 'open', true],
      ['5', 'Anjaliften', 'open', true],
      ['1', 'Linbanan', 'closed', false],
      ['2', 'Monneliften', 'closed', false],
    ]);
  });

  it('reads the slopes, and counts ungroomed ones as open like the page does', () => {
    expect(runs).toHaveLength(18);
    expect(runs.filter((i) => i.status === 'open')).toHaveLength(10);
    expect(runs.filter((i) => i.status === 'closed')).toHaveLength(8);
    expect(run('10')).toMatchObject({ source_name: 'Ingemarbacken', status: 'open' });
    expect(run('2')).toMatchObject({ source_name: 'Hassebacken', status: 'closed' });
    expect(runs.filter((i) => i.raw_status === 'offpist').every((i) => i.status === 'open')).toBe(true);
    expect(runs.some((i) => i.raw_status === 'offpist')).toBe(true);
  });

  it('leaves a slope unknown when its two rows disagree', () => {
    const row = (state: string) =>
      `<div class="tb-pr-list-row"><div class="tb-pr-list-nedfart">Byggis (1)</div><div class="tb-pr-list-status">${state}</div></div>`;
    const parse = (a: string, b: string) => adapter.parse({ official: raw.official + row(a) + row(b) }).filter((i) => i.source_name === 'Byggis');
    expect(parse('stangd', 'stangd')).toMatchObject([{ status: 'closed' }]);
    expect(parse('stangd', 'preparerad')).toMatchObject([{ status: 'unknown' }]);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' })).toThrow(/tarnaby/);
    expect(() => adapter.parse({})).toThrow(/missing/);
  });
});
