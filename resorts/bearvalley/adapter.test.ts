import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('bearvalley');
const raw = loadFixtures('bearvalley');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('bearvalley adapter', () => {
  it('reads every lift and trail', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([8, 1]);
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([80, 16]);
    expect(find('Pooh Bear')).toMatchObject({ kind: 'lift', status: 'closed' });
    expect(find('Pace Setter')).toEqual({ kind: 'run', source_name: 'Pace Setter', status: 'open', basis: 'groomed', raw_status: 'Open' });
    expect(find('Freefall')).toMatchObject({ kind: 'run', status: 'closed' });
  });

  it('counts scheduled as not open yet, and leaves a state it does not know unknown', () => {
    const now = (state: string) => find('Cub', adapter.parse({ official: raw.official.replaceAll('Open', state) }, config));
    expect(now('Scheduled')).toMatchObject({ status: 'closed', basis: 'planned to open' });
    expect(now('Hold')).toMatchObject({ status: 'unknown', raw_status: 'Hold' });
  });

  it("reads the page's time", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^\d{4}-12-28T07:57:00$/);
  });

  it('refuses a page without the tables', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('bearvalley: parsed 0 lifts');
  });
});
