import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('killington');
const raw = loadFixtures('killington');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('killington adapter', () => {
  it('reads every lift once, although the page lists each twice', () => {
    expect([count('lift'), count('lift', 'open')]).toEqual([19, 11]); // the page says 11 of 19
    expect(find('K-1 Express Gondola')).toEqual({
      kind: 'lift', source_name: 'K-1 Express Gondola', status: 'open', raw_status: 'open', sector: 'Killington Peak', hours: { opens: '08:00', closes: '16:00' },
    });
    expect(find('Ramshead Express Quad')).toMatchObject({ status: 'closed', basis: 'on hold' });
  });

  it('takes "12am – 12am" as no hours', () => {
    expect(find('Snowdon Six Express')).toEqual({ kind: 'lift', source_name: 'Snowdon Six Express', status: 'closed', raw_status: 'closed', sector: 'Snowdon' });
  });

  it('reads the trails and parks of every area, without the uphill routes', () => {
    expect(count('run', 'open')).toBe(22); // the page says 25 trails and 1 park, 4 of them parts below
    expect(find('East Fall - Upper')).toEqual({ kind: 'run', source_name: 'East Fall - Upper', status: 'open', raw_status: 'open', sector: 'North Ridge Area' });
    expect(find('Killington/Pico Interconnect')).toBeUndefined();
  });

  it('tells a park from the trail of the same name', () => {
    expect(items.filter((i) => i.source_name === 'The Stash').map((i) => [i.sector, i.source_id])).toEqual([['Bear Mountain', undefined], ['Skye Peak', 'park: The Stash']]);
  });

  it('makes parts that share a line on the map unknown when they differ', () => {
    const states = (...names: string[]) => names.map((n) => find(n)!.status);
    expect(states('Great Eastern - Upper', 'Great Eastern - Lower')).toEqual(['unknown', 'unknown']); // open, closed
    expect(states('Bittersweet - Upper', 'Bittersweet - Lower')).toEqual(['open', 'open']);
    expect(states('East Fall - Upper', 'East Fall - Lower')).toEqual(['open', 'closed']); // each has a line
  });

  it('does not take an expected or unfamiliar state for open or closed', () => {
    const withState = (s: string) => adapter.parse({ official: raw.official.replaceAll('-status="open"', `-status="${s}"`) }, config);
    expect(find('Rime', withState('expected'))).toMatchObject({ status: 'unknown', basis: 'expected, but not reported open yet' });
    expect(find('Rime', withState('event'))).toMatchObject({ status: 'unknown', raw_status: 'event' });
  });

  it('refuses a page without the lists', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('killington: 0 lifts and 0 trails');
  });
});
