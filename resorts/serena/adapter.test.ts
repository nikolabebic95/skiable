import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('serena');
const raw = loadFixtures('serena');
const items = adapter.parse(raw);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_id);
/** The states the slopes get when the page says `text`. */
const states = (text: string) => {
  const official = raw.official.replace(/2 \/ 9 [^.]*\./, text);
  return [...new Set(adapter.parse({ official }).filter((i) => i.kind === 'run').map((i) => i.status))];
};

// The page of the evening of 2026-12-28.
describe('serena adapter', () => {
  it('takes the named slopes and lifts as open and the rest as closed', () => {
    expect(names('run', 'open')).toEqual(['3a', 'B']);
    expect(names('run', 'closed')).toEqual(['1', '2', '3b', '4a', '4b', 'A', 'C']);
    expect(names('lift', 'open')).toEqual(['2', 'B']);
    expect(names('lift', 'closed')).toEqual(['1', '3', '4', 'A', 'C']);
  });

  it('reads none and all as such', () => {
    expect(states('0 / 9 rinnettä avoinna')).toEqual(['closed']);
    expect(states('9 / 9 rinnettä avoinna')).toEqual(['open']);
  });

  it('leaves the states unknown when the names do not add up', () => {
    expect(states('3 / 9 rinnettä avoinna: 3a, B')).toEqual(['unknown']);
    expect(states('2 / 9 rinnettä avoinna: 3a, 7')).toEqual(['unknown']);
    expect(states('2 / 10 rinnettä avoinna: 3a, B')).toEqual(['unknown']);
  });

  it('reads the update time', () => {
    expect(adapter.sourceChangedAt(raw)).toBe('2026-12-28T07:38:26+00:00');
  });

  it('reads the hours by weekday, and the days that differ', () => {
    const on = (day: string) => adapter.hours(raw, config, day).map((h) => `${h.opens}-${h.closes}`);
    expect(on('2026-12-29')).toEqual(['11:00-19:00']);
    expect(on('2026-12-31')).toEqual(['11:00-17:00']);
    expect(on('2027-01-01')).toEqual(['12:00-19:00']);
    expect(on('2027-01-11')).toEqual([]);
    expect(on('2027-01-12')).toEqual(['16:00-20:30']);
    expect(on('2027-01-17')).toEqual(['11:00-19:00']);
    expect(on('2027-03-01')).toEqual([]);
    expect(on('2027-03-02')).toEqual(['14:00-20:30']);
    expect(adapter.hours({ official: raw.official }, config, '2027-01-12')).toEqual([]);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' })).toThrow(/serena/);
    expect(() => adapter.parse({})).toThrow(/missing/);
  });
});
